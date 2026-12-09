"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { clsx } from "clsx";
import { Plus, X, Search, Loader2, Pencil, Trash2, Check } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { getInitials } from "@/lib/shared-utils";

interface PoolMember {
  id: string;
  fullName: string;
  email: string;
  currentTitle: string | null;
  location: string | null;
  addedAt: string;
}

interface Pool {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  candidates: PoolMember[];
}

interface PoolsResponse {
  success: boolean;
  data: Pool[];
}

interface CandidateHit {
  id: string;
  fullName: string;
  email: string;
  currentTitle: string | null;
  isAnonymous?: boolean;
}

interface CandidatesResponse {
  success: boolean;
  data: CandidateHit[];
}

const SEARCH_DEBOUNCE_MS = 250;
const SEARCH_LIMIT = 8;

function formatAdded(value: string): string {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function TalentPoolsPage() {
  const toast = useToast();
  const { data, mutate } = useSWR<PoolsResponse>("/api/communities");
  const pools = useMemo(() => (data?.success ? data.data : []), [data]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = pools.find((p) => p.id === selectedId) ?? pools[0] ?? null;

  // Create
  const [draftName, setDraftName] = useState("");
  const [creating, setCreating] = useState(false);

  // Rename
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");

  // Delete
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Add people
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);
  const { data: hitsData, isLoading: searching } = useSWR<CandidatesResponse>(
    debounced ? `/api/candidates?search=${encodeURIComponent(debounced)}&limit=${SEARCH_LIMIT}` : null
  );
  const memberIds = new Set(selected?.candidates.map((c) => c.id));
  const hits = (hitsData?.data ?? []).filter((c) => !c.isAnonymous);

  // Reset per-pool UI when switching pools
  useEffect(() => {
    setRenaming(false);
    setConfirmDelete(false);
    setQuery("");
  }, [selected?.id]);

  const createPool = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = draftName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const res = await fetch("/api/communities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setDraftName("");
      await mutate();
      setSelectedId(json.data.id);
      toast.success(`Created ${name}`);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't create the pool.");
    } finally {
      setCreating(false);
    }
  };

  const renamePool = async () => {
    if (!selected) return;
    const name = renameValue.trim();
    if (!name || name === selected.name) {
      setRenaming(false);
      return;
    }
    const res = await fetch(`/api/communities/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const json = await res.json();
    if (json.success) {
      setRenaming(false);
      mutate();
    } else {
      toast.error(json.error || "Couldn't rename the pool.");
    }
  };

  const deletePool = async () => {
    if (!selected) return;
    const res = await fetch(`/api/communities/${selected.id}`, { method: "DELETE" });
    const json = await res.json();
    setConfirmDelete(false);
    if (json.success) {
      toast.success(`Deleted ${selected.name}. The candidates are still in your list.`);
      setSelectedId(null);
      mutate();
    } else {
      toast.error(json.error || "Couldn't delete the pool.");
    }
  };

  const addMember = async (candidate: CandidateHit) => {
    if (!selected) return;
    setBusyId(candidate.id);
    try {
      const res = await fetch(`/api/communities/${selected.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId: candidate.id }),
      });
      const json = await res.json();
      if (!json.success && res.status !== 409) throw new Error(json.error);
      await mutate();
    } catch {
      toast.error(`Couldn't add ${candidate.fullName}.`);
    } finally {
      setBusyId(null);
    }
  };

  const removeMember = async (member: PoolMember) => {
    if (!selected) return;
    setBusyId(member.id);
    try {
      const res = await fetch(`/api/communities/${selected.id}/members?candidateId=${member.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      await mutate();
    } catch {
      toast.error(`Couldn't remove ${member.fullName}.`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-6 px-4 py-7 sm:px-8 lg:pb-12">
      {/* Title and create */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.03em] text-ink">Talent pools</h1>
          <p className="text-[15px] text-ink-muted">Keep strong people close for the next opening.</p>
        </div>
        <form onSubmit={createPool} className="flex gap-2">
          <label htmlFor="new-pool" className="sr-only">
            New pool name
          </label>
          <input
            id="new-pool"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            placeholder="New pool name"
            maxLength={100}
            className="h-10 w-56 rounded-lg border border-line bg-white px-3 text-[14px] focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10"
          />
          <button
            type="submit"
            disabled={creating || !draftName.trim()}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-[14px] font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Create pool
          </button>
        </form>
      </section>

      {!data ? (
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <div className="h-64 animate-pulse rounded-2xl border border-line bg-white" />
          <div className="h-64 animate-pulse rounded-2xl border border-line bg-white" />
        </div>
      ) : pools.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-16 text-center">
          <h2 className="text-[17px] font-semibold text-ink">No talent pools yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-[14.5px] text-ink-muted">
            Create a pool like &quot;Cloud engineers&quot; or &quot;Silver medallists&quot;, then add people from here or
            from the Candidates page.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          {/* Pool list */}
          <nav aria-label="Talent pools" className="flex flex-col gap-1 self-start rounded-2xl border border-line bg-white p-2">
            {pools.map((pool) => {
              const on = pool.id === selected?.id;
              return (
                <button
                  key={pool.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSelectedId(pool.id)}
                  className={clsx(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                    on ? "bg-ink text-white" : "text-ink hover:bg-surface"
                  )}
                >
                  <span
                    className={clsx(
                      "grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[14px] font-semibold",
                      on ? "bg-white/15" : "bg-surface"
                    )}
                  >
                    {pool.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-[14.5px] font-medium">{pool.name}</span>
                    <span className={clsx("text-[12.5px]", on ? "text-white/70" : "text-ink-muted")}>
                      {pool.memberCount} {pool.memberCount === 1 ? "person" : "people"}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Selected pool */}
          {selected && (
            <section className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                {renaming ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      renamePool();
                    }}
                    className="flex items-center gap-2"
                  >
                    <label htmlFor="rename-pool" className="sr-only">
                      Pool name
                    </label>
                    <input
                      id="rename-pool"
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      maxLength={100}
                      className="h-10 rounded-lg border border-line px-3 text-[18px] font-semibold focus:outline-none focus:ring-2 focus:ring-ink/10"
                    />
                    <button type="submit" aria-label="Save name" className="grid h-10 w-10 place-items-center rounded-lg bg-ink text-white">
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenaming(false)}
                      aria-label="Cancel"
                      className="grid h-10 w-10 place-items-center rounded-lg border border-line text-ink-muted"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </form>
                ) : (
                  <div className="flex flex-col gap-1">
                    <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">{selected.name}</h2>
                    <p className="text-[14px] text-ink-muted">
                      {selected.description || `${selected.memberCount} ${selected.memberCount === 1 ? "person" : "people"}`}
                    </p>
                  </div>
                )}
                {!renaming && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRenameValue(selected.name);
                        setRenaming(true);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-[13.5px] font-medium text-ink hover:bg-surface"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-[13.5px] font-medium text-ink hover:border-red-200 hover:bg-red-50 hover:text-primary-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                )}
              </div>

              {confirmDelete && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                  <p className="text-[14px] text-red-900">
                    Delete &quot;{selected.name}&quot;? The people in it stay in your candidates list.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="h-9 rounded-lg border border-line bg-white px-3 text-[13.5px] font-medium text-ink"
                    >
                      Keep it
                    </button>
                    <button
                      type="button"
                      onClick={deletePool}
                      className="h-9 rounded-lg bg-primary px-3 text-[13.5px] font-semibold text-white hover:bg-primary-hover"
                    >
                      Delete pool
                    </button>
                  </div>
                </div>
              )}

              {/* Add people */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Add people: search by name or email"
                  aria-label="Search candidates to add"
                  className="h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-[14px] focus:border-ink/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-ink/10"
                />
                {debounced && (
                  <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-80 overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-card">
                    {searching ? (
                      <p className="px-3 py-3 text-[14px] text-ink-muted">Searching…</p>
                    ) : hits.length === 0 ? (
                      <p className="px-3 py-3 text-[14px] text-ink-muted">No candidates match.</p>
                    ) : (
                      hits.map((c) => {
                        const inPool = memberIds.has(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            disabled={inPool || busyId === c.id}
                            onClick={() => addMember(c)}
                            className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-surface disabled:hover:bg-transparent"
                          >
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate text-[14px] font-medium text-ink">{c.fullName}</span>
                              <span className="truncate text-[12.5px] text-ink-muted">{c.currentTitle || c.email}</span>
                            </span>
                            <span className="shrink-0 text-[13px] font-medium text-ink-muted">
                              {inPool ? "In pool" : busyId === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Members */}
              {selected.candidates.length === 0 ? (
                <p className="rounded-xl bg-surface px-4 py-8 text-center text-[14px] text-ink-muted">
                  No one in this pool yet. Search above, or select people on the{" "}
                  <Link href="/dashboard/candidates" className="font-medium text-ink underline">
                    Candidates
                  </Link>{" "}
                  page and choose Add to talent pool.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {selected.candidates.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 py-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-[12px] font-semibold text-white">
                        {getInitials(m.fullName)}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <Link href={`/dashboard/candidates/${m.id}`} className="truncate text-[14.5px] font-medium text-ink hover:underline">
                          {m.fullName}
                        </Link>
                        <span className="truncate text-[12.5px] text-ink-muted">{m.currentTitle || m.location || m.email}</span>
                      </span>
                      <span className="hidden text-[13px] text-ink-muted sm:inline">Added {formatAdded(m.addedAt)}</span>
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() => removeMember(m)}
                        aria-label={`Remove ${m.fullName} from ${selected.name}`}
                        title="Remove from pool"
                        className="grid h-8 w-8 place-items-center rounded-md text-ink-muted hover:bg-surface hover:text-ink disabled:opacity-50"
                      >
                        {busyId === m.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
