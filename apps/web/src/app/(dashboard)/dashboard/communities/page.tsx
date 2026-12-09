"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { clsx } from "clsx";
import { Loader2, Mail, Pencil, Plus, Search, Trash2, UsersRound, X } from "lucide-react";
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

interface MutationResponse {
  success: boolean;
  error?: string;
  data?: { id: string };
}

const SEARCH_DEBOUNCE_MS = 250;
const SEARCH_LIMIT = 8;
const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;
/** Show the member filter once a pool is bigger than this */
const MEMBER_FILTER_THRESHOLD = 6;

const INPUT =
  "w-full rounded-lg border border-line bg-white px-3 text-[14px] text-ink placeholder:text-ink-soft focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10";

function people(count: number): string {
  return `${count} ${count === 1 ? "person" : "people"}`;
}

function formatAdded(value: string): string {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Name + description form used for both creating and editing a pool. */
function PoolForm({
  initialName = "",
  initialDescription = "",
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}: {
  initialName?: string;
  initialDescription?: string;
  submitLabel: string;
  busy: boolean;
  onSubmit: (name: string, description: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSubmit(name.trim(), description.trim());
      }}
      className="flex flex-col gap-2"
    >
      <label className="sr-only" htmlFor="pool-name">
        Pool name
      </label>
      <input
        id="pool-name"
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={MAX_NAME_LENGTH}
        placeholder="Pool name, like Cloud engineers"
        className={clsx(INPUT, "h-10")}
      />
      <label className="sr-only" htmlFor="pool-description">
        What this pool is for
      </label>
      <textarea
        id="pool-description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={MAX_DESCRIPTION_LENGTH}
        rows={2}
        placeholder="What it's for (optional)"
        className={clsx(INPUT, "resize-none py-2")}
      />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="btn btn-ghost btn-sm">
          Cancel
        </button>
        <button type="submit" disabled={busy || !name.trim()} className="btn btn-dark btn-sm">
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

export default function TalentPoolsPage() {
  const toast = useToast();
  const { data, mutate } = useSWR<PoolsResponse>("/api/communities");
  const pools = useMemo(() => (data?.success ? data.data : []), [data]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = pools.find((p) => p.id === selectedId) ?? pools[0] ?? null;

  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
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

  // Filter people already in the pool
  const [memberFilter, setMemberFilter] = useState("");
  const members = useMemo(() => {
    const list = selected?.candidates ?? [];
    const q = memberFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter((m) =>
      [m.fullName, m.email, m.currentTitle ?? "", m.location ?? ""].some((v) => v.toLowerCase().includes(q))
    );
  }, [selected, memberFilter]);

  // Reset per-pool UI when switching pools
  useEffect(() => {
    setEditing(false);
    setConfirmDelete(false);
    setQuery("");
    setMemberFilter("");
  }, [selected?.id]);

  const createPool = async (name: string, description: string) => {
    setSaving(true);
    try {
      const res = await fetch("/api/communities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description }),
      });
      const json: MutationResponse = await res.json();
      if (!json.success || !json.data) throw new Error(json.error);
      setShowCreate(false);
      await mutate();
      setSelectedId(json.data.id);
      toast.success(`Created ${name}`);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't create the pool.");
    } finally {
      setSaving(false);
    }
  };

  const savePool = async (name: string, description: string) => {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/communities/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description }),
      });
      const json: MutationResponse = await res.json();
      if (!json.success) throw new Error(json.error);
      setEditing(false);
      await mutate();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't save the pool.");
    } finally {
      setSaving(false);
    }
  };

  const deletePool = async () => {
    if (!selected) return;
    const res = await fetch(`/api/communities/${selected.id}`, { method: "DELETE" });
    const json: MutationResponse = await res.json();
    setConfirmDelete(false);
    if (json.success) {
      toast.success(`Deleted ${selected.name}. The people in it are still in Candidates.`);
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
      const json: MutationResponse = await res.json();
      if (!json.success && res.status !== 409) throw new Error(json.error);
      await mutate();
      toast.success(`Added ${candidate.fullName}`);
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
      const res = await fetch(`/api/communities/${selected.id}/members?candidateId=${member.id}`, {
        method: "DELETE",
      });
      const json: MutationResponse = await res.json();
      if (!json.success) throw new Error(json.error);
      await mutate();
    } catch {
      toast.error(`Couldn't remove ${member.fullName}.`);
    } finally {
      setBusyId(null);
    }
  };

  const totalPeople = new Set(pools.flatMap((p) => p.candidates.map((c) => c.id))).size;

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-6 px-4 py-7 sm:px-8 lg:pb-12">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.03em] text-ink">Talent pools</h1>
          <p className="text-[15px] text-ink-muted">
            {pools.length > 0
              ? `${pools.length} ${pools.length === 1 ? "pool" : "pools"}, ${people(totalPeople)} kept close for the next opening.`
              : "Keep strong people close for the next opening."}
          </p>
        </div>
        <button type="button" onClick={() => setShowCreate(true)} className="btn btn-primary">
          <Plus className="h-4 w-4" aria-hidden="true" />
          New pool
        </button>
      </section>

      {!data ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="h-64 animate-pulse rounded-2xl border border-line bg-white" />
          <div className="h-64 animate-pulse rounded-2xl border border-line bg-white" />
        </div>
      ) : pools.length === 0 && !showCreate ? (
        <div className="rounded-2xl border border-line bg-white px-6 py-16 text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-black/[0.04] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
            <UsersRound className="h-6 w-6 text-ink-soft" aria-hidden="true" />
          </div>
          <h2 className="text-[17px] font-semibold text-ink">No talent pools yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-[14.5px] text-ink-muted">
            Make a pool like &quot;Cloud engineers&quot; or &quot;Silver medallists&quot;, then add people from here or
            from the Candidates page.
          </p>
          <button type="button" onClick={() => setShowCreate(true)} className="btn btn-secondary mt-5">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Make your first pool
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* Pool list */}
          <div className="flex flex-col gap-3 self-start">
            {showCreate && (
              <div className="rounded-2xl border border-line bg-white p-3 shadow-card">
                <p className="mb-2 px-1 text-[13px] font-semibold text-ink">New pool</p>
                <PoolForm
                  submitLabel="Create"
                  busy={saving}
                  onSubmit={createPool}
                  onCancel={() => setShowCreate(false)}
                />
              </div>
            )}
            <nav aria-label="Talent pools" className="flex flex-col gap-0.5 rounded-2xl border border-line bg-white p-1.5">
              {pools.map((pool) => {
                const on = pool.id === selected?.id;
                return (
                  <button
                    key={pool.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSelectedId(pool.id)}
                    className={clsx(
                      "flex items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                      on
                        ? "bg-black/[0.055] shadow-[inset_0_1px_0_rgba(255,255,255,0.7),inset_0_0_0_1px_rgba(11,11,15,0.04)]"
                        : "hover:bg-black/[0.03]"
                    )}
                  >
                    <span
                      className={clsx(
                        "grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-[14px] font-semibold",
                        on
                          ? "bg-ink text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                          : "bg-black/[0.05] text-ink-muted"
                      )}
                    >
                      {pool.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[14.5px] font-medium text-ink">{pool.name}</span>
                      {pool.description && (
                        <span className="truncate text-[12.5px] text-ink-muted">{pool.description}</span>
                      )}
                    </span>
                    <span className="shrink-0 font-mono text-[12px] text-ink-soft">{pool.memberCount}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Selected pool */}
          {selected && (
            <section className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-6">
              {editing ? (
                <PoolForm
                  initialName={selected.name}
                  initialDescription={selected.description ?? ""}
                  submitLabel="Save"
                  busy={saving}
                  onSubmit={savePool}
                  onCancel={() => setEditing(false)}
                />
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">{selected.name}</h2>
                    <p className="text-[14px] text-ink-muted">
                      {selected.description ? `${selected.description} · ` : ""}
                      {people(selected.memberCount)}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => setEditing(true)} className="btn btn-secondary btn-sm">
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      aria-label={`Delete ${selected.name}`}
                      className="btn btn-ghost btn-icon btn-sm hover:text-primary"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {confirmDelete && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary/[0.06] px-4 py-3 shadow-[inset_0_0_0_1px_rgba(227,27,35,0.12)]"
                >
                  <p className="text-[14px] text-ink">
                    Delete &quot;{selected.name}&quot;? The people in it stay in Candidates.
                  </p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setConfirmDelete(false)} className="btn btn-outline btn-sm">
                      Keep it
                    </button>
                    <button type="button" onClick={deletePool} className="btn btn-destructive btn-sm">
                      Delete pool
                    </button>
                  </div>
                </div>
              )}

              {/* Add people */}
              <div className="relative">
                <Plus className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Add people by name or email"
                  aria-label="Search candidates to add"
                  className="h-10 w-full rounded-xl bg-black/[0.035] pl-9 pr-3 text-[14px] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.7),inset_0_0_0_1px_rgba(11,11,15,0.04)] placeholder:text-ink-soft focus:bg-white focus:shadow-[0_1px_3px_rgba(11,11,15,0.08),inset_0_0_0_1px_rgba(11,11,15,0.12)] focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
                />
                {debounced && (
                  <div className="absolute inset-x-0 top-full z-10 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-modal">
                    {searching ? (
                      <p className="px-3 py-3 text-[14px] text-ink-muted">Searching…</p>
                    ) : hits.length === 0 ? (
                      <p className="px-3 py-3 text-[14px] text-ink-muted">No candidates match.</p>
                    ) : (
                      hits.map((c) => {
                        const inPool = memberIds.has(c.id);
                        return (
                          <div key={c.id} className="flex items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-black/[0.03]">
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-black/[0.06] text-[11px] font-semibold text-ink">
                              {getInitials(c.fullName)}
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="truncate text-[14px] font-medium text-ink">{c.fullName}</span>
                              <span className="truncate text-[12.5px] text-ink-muted">{c.currentTitle || c.email}</span>
                            </span>
                            {inPool ? (
                              <span className="text-[13px] text-ink-soft">In pool</span>
                            ) : (
                              <button
                                type="button"
                                disabled={busyId === c.id}
                                onClick={() => addMember(c)}
                                className="btn btn-secondary btn-sm"
                              >
                                {busyId === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : "Add"}
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Members */}
              {selected.candidates.length === 0 ? (
                <p className="rounded-xl bg-black/[0.025] px-4 py-10 text-center text-[14px] text-ink-muted">
                  No one in this pool yet. Search above, or pick people on the{" "}
                  <Link href="/dashboard/candidates" className="font-medium text-ink underline">
                    Candidates
                  </Link>{" "}
                  page and choose Add to talent pool.
                </p>
              ) : (
                <div>
                  <div className="mb-1 flex items-center justify-between gap-3">
                    <h3 className="text-[13px] font-semibold text-ink">
                      People <span className="font-normal text-ink-soft">{selected.candidates.length}</span>
                    </h3>
                    {selected.candidates.length > MEMBER_FILTER_THRESHOLD && (
                      <label className="relative">
                        <span className="sr-only">Filter people in this pool</span>
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
                        <input
                          value={memberFilter}
                          onChange={(e) => setMemberFilter(e.target.value)}
                          placeholder="Filter"
                          className="h-8 w-44 rounded-lg bg-black/[0.035] pl-8 pr-2 text-[13px] focus:bg-white focus:outline-none focus:ring-2 focus:ring-ink/10"
                        />
                      </label>
                    )}
                  </div>
                  <ul className="-mx-2">
                    {members.map((m) => (
                      <li key={m.id} className="group flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-black/[0.025]">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-[12px] font-semibold text-white">
                          {getInitials(m.fullName)}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <Link
                            href={`/dashboard/candidates/${m.id}`}
                            className="truncate text-[14.5px] font-medium text-ink hover:underline"
                          >
                            {m.fullName}
                          </Link>
                          <span className="truncate text-[12.5px] text-ink-muted">
                            {[m.currentTitle, m.location].filter(Boolean).join(" · ") || m.email}
                          </span>
                        </span>
                        <span className="hidden text-[12.5px] text-ink-soft sm:inline">Added {formatAdded(m.addedAt)}</span>
                        <a
                          href={`mailto:${m.email}`}
                          aria-label={`Email ${m.fullName}`}
                          title="Email"
                          className="btn btn-ghost btn-icon btn-sm opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                        >
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => removeMember(m)}
                          aria-label={`Remove ${m.fullName} from ${selected.name}`}
                          title="Remove from pool"
                          className="btn btn-ghost btn-icon btn-sm"
                        >
                          {busyId === m.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </li>
                    ))}
                    {members.length === 0 && (
                      <li className="px-2 py-6 text-center text-[13.5px] text-ink-muted">No one here matches.</li>
                    )}
                  </ul>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
