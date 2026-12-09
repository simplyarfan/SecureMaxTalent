"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { ArrowRight, MoreHorizontal, Search, ChevronDown, Loader2 } from "lucide-react";
import { getInitials } from "@/lib/shared-utils";
import { useToast } from "@/contexts/ToastContext";

export interface BoardApplication {
  id: string;
  status: string;
  createdAt: string;
  updatedAt?: string;
  isGuest?: boolean;
  candidate: { id: string; fullName: string; email: string; currentTitle?: string; currentCompany?: string };
  aiMatchScore?: { overallScore: number; overallLabel: string } | null;
}

// Columns, in order. Hired sits at the end, narrower.
const COLUMNS = [
  { status: "NEW", label: "New", dot: "bg-[#c6c6cd]" },
  { status: "SCREENING", label: "Screening", dot: "bg-[#9a9aa3]" },
  { status: "INTERVIEW", label: "Interview", dot: "bg-[#3a3a42]" },
  { status: "OFFER", label: "Offer", dot: "bg-primary" },
  { status: "HIRED", label: "Hired", dot: "bg-emerald-500" },
] as const;

const CLOSED_LABELS: Record<string, string> = {
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrew",
  HIRED_ELSEWHERE: "Hired for another job",
};

const DAY_MS = 24 * 60 * 60 * 1000;
const STALE_DAYS = 5;

function daysSince(value?: string): number {
  if (!value) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / DAY_MS));
}

function profileHref(jobId: string, app: BoardApplication): string {
  return app.isGuest
    ? `/dashboard/jobs/${jobId}/applications/${app.id}`
    : `/dashboard/jobs/${jobId}/applicants/${app.candidate.id}`;
}

interface PipelineBoardProps {
  jobId: string;
  applications: BoardApplication[];
  /** Called after a move is saved, to refetch the job */
  onChanged: () => void;
}

export function PipelineBoard({ jobId, applications, onChanged }: PipelineBoardProps) {
  const toast = useToast();
  const [query, setQuery] = useState("");
  // Optimistic stage per application while the save is in flight
  const [pending, setPending] = useState<Record<string, string>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [confirmHire, setConfirmHire] = useState<BoardApplication | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuFor(null);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return applications
      .map((a) => (pending[a.id] ? { ...a, status: pending[a.id] } : a))
      .filter((a) => !q || a.candidate.fullName.toLowerCase().includes(q) || a.candidate.email.toLowerCase().includes(q));
  }, [applications, pending, query]);

  const byStatus = (status: string) => visible.filter((a) => a.status === status);
  const closed = visible.filter((a) => a.status in CLOSED_LABELS);

  const move = async (app: BoardApplication, status: string, confirmed = false) => {
    if (app.status === status) return;
    // Hiring has side effects, so it always asks first
    if (status === "HIRED" && !confirmed) {
      setConfirmHire(app);
      return;
    }
    setPending((p) => ({ ...p, [app.id]: status }));
    try {
      const res = await fetch(`/api/applications/${app.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      const label = COLUMNS.find((c) => c.status === status)?.label ?? status;
      toast.success(status === "HIRED" ? `${app.candidate.fullName} is hired` : `${app.candidate.fullName} moved to ${label}`);
      await onChanged();
    } catch {
      toast.error(`Couldn't move ${app.candidate.fullName}. Please try again.`);
    } finally {
      setPending((p) => {
        const { [app.id]: _, ...rest } = p;
        return rest;
      });
    }
  };

  const nextStage = (status: string) => {
    const i = COLUMNS.findIndex((c) => c.status === status);
    return i >= 0 && i < COLUMNS.length - 1 ? COLUMNS[i + 1] : null;
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find someone on this job"
            aria-label="Find a candidate on this job"
            className="h-9 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-[14px] focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10"
          />
        </div>
        <p className="text-[13px] text-ink-muted">Drag a card, or use the arrow to move someone to the next stage.</p>
      </div>

      <div className="grid gap-4 overflow-x-auto pb-2 lg:grid-cols-[repeat(4,minmax(220px,1fr))_minmax(200px,0.85fr)]">
        {COLUMNS.map((col) => {
          const cards = byStatus(col.status);
          return (
            <section
              key={col.status}
              aria-label={`${col.label}, ${cards.length}`}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                setDropTarget(col.status);
              }}
              onDragLeave={() => setDropTarget((t) => (t === col.status ? null : t))}
              onDrop={(e) => {
                e.preventDefault();
                const app = visible.find((a) => a.id === dragId);
                setDragId(null);
                setDropTarget(null);
                if (app) move(app, col.status);
              }}
              className={clsx(
                "flex min-h-[320px] flex-col gap-2.5 rounded-2xl p-3 transition-colors",
                col.status === "HIRED" ? "bg-emerald-50/50" : "bg-surface",
                dropTarget === col.status && "ring-2 ring-ink/20"
              )}
            >
              <div className="flex items-center justify-between px-1 pb-1">
                <h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                  <span className={clsx("h-2 w-2 rounded-full", col.dot)} aria-hidden="true" />
                  {col.label}
                </h2>
                <span className="rounded-full bg-white px-2 font-mono text-[12px] text-ink-muted">{cards.length}</span>
              </div>

              {cards.map((app) => {
                const days = daysSince(app.updatedAt ?? app.createdAt);
                const next = nextStage(app.status);
                const saving = !!pending[app.id];
                const subtitle = [app.candidate.currentTitle, app.candidate.currentCompany].filter(Boolean).join(" at ");
                return (
                  <article
                    key={app.id}
                    draggable={!saving}
                    onDragStart={(e) => {
                      setDragId(app.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setDropTarget(null);
                    }}
                    className={clsx(
                      "group rounded-xl border border-line bg-white p-3.5 shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-shadow hover:shadow-subtle",
                      dragId === app.id && "opacity-50",
                      saving && "opacity-70"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-[12px] font-semibold text-white">
                        {getInitials(app.candidate.fullName)}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <Link href={profileHref(jobId, app)} className="truncate text-[14.5px] font-medium text-ink hover:underline">
                          {app.candidate.fullName}
                        </Link>
                        <span className="truncate text-[12.5px] text-ink-muted">{subtitle || app.candidate.email}</span>
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          title="Days since this application last changed"
                          className={clsx(
                            "rounded-full px-2 py-0.5 font-mono text-[11.5px]",
                            days >= STALE_DAYS && app.status !== "HIRED" ? "bg-amber-50 text-amber-700" : "bg-surface text-ink-muted"
                          )}
                        >
                          {days === 0 ? "today" : `${days}d`}
                        </span>
                        {app.aiMatchScore && (
                          <span
                            title="AI match with the job"
                            className="rounded-full bg-surface px-2 py-0.5 text-[11.5px] font-medium text-ink"
                          >
                            {app.aiMatchScore.overallScore}% match
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        {saving && <Loader2 className="h-4 w-4 animate-spin text-ink-muted" />}
                        <div className="relative" ref={menuFor === app.id ? menuRef : undefined}>
                          <button
                            type="button"
                            onClick={() => setMenuFor((m) => (m === app.id ? null : app.id))}
                            aria-label={`More actions for ${app.candidate.fullName}`}
                            aria-haspopup="menu"
                            aria-expanded={menuFor === app.id}
                            className="grid h-8 w-8 place-items-center rounded-md text-ink-muted hover:bg-surface hover:text-ink"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                          {menuFor === app.id && (
                            <div role="menu" className="absolute right-0 top-full z-20 mt-1 w-48 rounded-xl border border-line bg-white p-1 shadow-card">
                              <p className="px-3 pb-1 pt-2 text-[11.5px] font-medium uppercase tracking-wide text-ink-soft">Move to</p>
                              {COLUMNS.filter((c) => c.status !== app.status).map((c) => (
                                <button
                                  key={c.status}
                                  role="menuitem"
                                  type="button"
                                  onClick={() => {
                                    setMenuFor(null);
                                    move(app, c.status);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[14px] text-ink hover:bg-surface"
                                >
                                  <span className={clsx("h-2 w-2 rounded-full", c.dot)} /> {c.label}
                                </button>
                              ))}
                              <div className="my-1 border-t border-line" />
                              <Link
                                role="menuitem"
                                href={`${profileHref(jobId, app)}${app.isGuest ? "" : "?action=reject"}`}
                                className="flex w-full items-center rounded-lg px-3 py-2 text-[14px] text-primary-700 hover:bg-red-50"
                              >
                                Reject…
                              </Link>
                            </div>
                          )}
                        </div>
                        {next && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => move(app, next.status)}
                            aria-label={`Move ${app.candidate.fullName} to ${next.label}`}
                            title={`Move to ${next.label}`}
                            className="grid h-8 w-8 place-items-center rounded-md border border-line text-ink hover:bg-ink hover:text-white disabled:opacity-50"
                          >
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}

              {cards.length === 0 && (
                <div className="grid flex-1 place-items-center rounded-xl border border-dashed border-line px-3 py-8 text-center text-[13px] text-ink-soft">
                  No one here yet
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Closed applications */}
      {closed.length > 0 && (
        <section className="rounded-2xl border border-line bg-white">
          <button
            type="button"
            onClick={() => setShowClosed((s) => !s)}
            aria-expanded={showClosed}
            className="flex w-full items-center justify-between px-5 py-3.5 text-[14px] font-medium text-ink"
          >
            Not moving forward ({closed.length})
            <ChevronDown className={clsx("h-4 w-4 text-ink-muted transition-transform", showClosed && "rotate-180")} />
          </button>
          {showClosed && (
            <ul className="divide-y divide-line border-t border-line">
              {closed.map((app) => (
                <li key={app.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <Link href={profileHref(jobId, app)} className="text-[14px] text-ink hover:underline">
                    {app.candidate.fullName}
                  </Link>
                  <span className="flex items-center gap-3">
                    <span className="text-[13px] text-ink-muted">{CLOSED_LABELS[app.status]}</span>
                    {app.status !== "HIRED_ELSEWHERE" && (
                      <button
                        type="button"
                        onClick={() => move(app, "SCREENING")}
                        className="text-[13px] font-medium text-ink-muted hover:text-ink"
                      >
                        Reopen
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Hire confirmation */}
      {confirmHire && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="hire-title">
          <button type="button" aria-label="Cancel" className="absolute inset-0 bg-black/40" onClick={() => setConfirmHire(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-modal">
            <h2 id="hire-title" className="text-[18px] font-semibold text-ink">
              Hire {confirmHire.candidate.fullName}?
            </h2>
            <p className="mt-2 text-[14.5px] text-ink-muted">
              They&apos;ll be marked as hired for this job. Any other jobs they&apos;re still in will be closed as
              &quot;Hired for another job&quot;.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmHire(null)}
                className="h-10 rounded-lg border border-line px-4 text-[14px] font-medium text-ink hover:bg-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const app = confirmHire;
                  setConfirmHire(null);
                  move(app, "HIRED", true);
                }}
                className="h-10 rounded-lg bg-emerald-600 px-4 text-[14px] font-semibold text-white hover:bg-emerald-700"
              >
                Hire
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
