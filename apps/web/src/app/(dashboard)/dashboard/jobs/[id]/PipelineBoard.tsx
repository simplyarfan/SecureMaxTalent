"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { ArrowRight, CheckCircle2, ChevronDown, Clock, Loader2, MoreHorizontal, RotateCcw, Search, Sparkles, UserX } from "lucide-react";
import { getInitials } from "@/lib/shared-utils";
import { useToast } from "@/contexts/ToastContext";
import { RejectDialog } from "@/components/applications/RejectDialog";
import { STAGE_TARGET_DAYS, daysBetween, daysOverTarget, stageHealth } from "@/lib/stage-targets";

export interface BoardApplication {
  id: string;
  status: string;
  createdAt: string;
  updatedAt?: string;
  /** When they entered the current stage (from the job API) */
  stageEnteredAt?: string;
  isGuest?: boolean;
  candidate: { id: string; fullName: string; email: string; currentTitle?: string; currentCompany?: string };
  aiMatchScore?: { overallScore: number; overallLabel: string } | null;
}

// Columns, in order. Hired sits at the end, narrower.
// `action` is the label of the button that moves someone INTO this stage.
const COLUMNS = [
  { status: "NEW", label: "New", hint: "Just applied", action: "Move to New", dot: "bg-[#c6c6cd]" },
  { status: "SCREENING", label: "Screening", hint: "Checking their CV", action: "Start screening", dot: "bg-[#9a9aa3]" },
  { status: "INTERVIEW", label: "Interview", hint: "Talking to them", action: "Move to interview", dot: "bg-[#3a3a42]" },
  { status: "OFFER", label: "Offer", hint: "Making an offer", action: "Move to offer", dot: "bg-primary" },
  { status: "HIRED", label: "Hired", hint: "Said yes", action: "Mark as hired", dot: "bg-emerald-500" },
] as const;

const OPEN_STATUSES: readonly string[] = ["NEW", "SCREENING", "INTERVIEW", "OFFER"];

const CLOSED_LABELS: Record<string, string> = {
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrew",
  HIRED_ELSEWHERE: "Hired for another job",
};

const STRONG_MATCH = 70;
const MENU_WIDTH = 220;
const MENU_GAP = 4;

function stageAge(days: number, status: string): string {
  const span = `${days} ${days === 1 ? "day" : "days"}`;
  if (status === "NEW") return days === 0 ? "Applied today" : `Applied ${span} ago`;
  if (status === "HIRED") return days === 0 ? "Hired today" : `Hired ${span} ago`;
  return days === 0 ? "Moved here today" : `Here for ${span}`;
}

function daysSince(value?: string): number {
  return value ? daysBetween(value) : 0;
}

function targetNote(status: string, days: number): string | undefined {
  const target = STAGE_TARGET_DAYS[status];
  if (target === undefined) return undefined;
  const over = daysOverTarget(status, days);
  return over > 0
    ? `${over} ${over === 1 ? "day" : "days"} past the ${target}-day target for this stage`
    : `Target for this stage is ${target} days`;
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
  // The menu is fixed-positioned so the scrolling board can't clip it
  const [menuFor, setMenuFor] = useState<{ id: string; top: number; left: number } | null>(null);
  const [confirmHire, setConfirmHire] = useState<BoardApplication | null>(null);
  const [rejecting, setRejecting] = useState<BoardApplication | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("[data-menu-trigger]")) return;
      if (menuRef.current && !menuRef.current.contains(target)) setMenuFor(null);
    };
    const close = () => setMenuFor(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, []);

  const openMenu = (id: string, button: HTMLElement) => {
    if (menuFor?.id === id) {
      setMenuFor(null);
      return;
    }
    const rect = button.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8));
    setMenuFor({ id, top: rect.bottom + MENU_GAP, left });
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return applications
      .map((a) => (pending[a.id] ? { ...a, status: pending[a.id] } : a))
      .filter((a) => !q || a.candidate.fullName.toLowerCase().includes(q) || a.candidate.email.toLowerCase().includes(q));
  }, [applications, pending, query]);

  const lateCount = (cards: BoardApplication[]) =>
    cards.filter((a) => stageHealth(a.status, daysSince(a.stageEnteredAt ?? a.updatedAt ?? a.createdAt)) === "overdue").length;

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
  // Only one step back, to undo a mistake. Hired is final.
  const prevStage = (status: string) => {
    const i = COLUMNS.findIndex((c) => c.status === status);
    return i > 0 && status !== "HIRED" ? COLUMNS[i - 1] : null;
  };
  /** People move one stage at a time, so nobody skips screening or interviews. */
  const canDropOn = (app: BoardApplication, status: string) => {
    const next = nextStage(app.status);
    const prev = prevStage(app.status);
    return next?.status === status || prev?.status === status;
  };
  const dragged = dragId ? visible.find((a) => a.id === dragId) ?? null : null;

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
        <p className="text-[13px] text-ink-muted">People move one stage at a time. Use the button on a card, or drag it to the next column.</p>
      </div>

      <div className="grid gap-4 overflow-x-auto pb-2 lg:grid-cols-[repeat(4,minmax(220px,1fr))_minmax(200px,0.85fr)]">
        {COLUMNS.map((col) => {
          const cards = byStatus(col.status);
          return (
            <section
              key={col.status}
              aria-label={`${col.label}, ${cards.length}`}
              onDragOver={(e) => {
                if (!dragged || !canDropOn(dragged, col.status)) return;
                e.preventDefault();
                setDropTarget(col.status);
              }}
              onDragLeave={() => setDropTarget((t) => (t === col.status ? null : t))}
              onDrop={(e) => {
                e.preventDefault();
                const app = visible.find((a) => a.id === dragId);
                setDragId(null);
                setDropTarget(null);
                if (app && canDropOn(app, col.status)) move(app, col.status);
              }}
              className={clsx(
                "flex min-h-[320px] flex-col gap-2.5 rounded-2xl p-3 transition-colors",
                col.status === "HIRED" ? "bg-emerald-50/50" : "bg-surface",
                dropTarget === col.status && "ring-2 ring-ink/20",
                dragged && dragged.status !== col.status && !canDropOn(dragged, col.status) && "opacity-40"
              )}
            >
              <div className="flex items-center justify-between px-1 pb-1">
                <h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink" title={col.hint}>
                  <span className={clsx("h-2 w-2 rounded-full", col.dot)} aria-hidden="true" />
                  {col.label}
                </h2>
                <span className="flex items-center gap-1.5">
                  {lateCount(cards) > 0 && (
                    <span
                      className="rounded-full bg-primary/[0.08] px-2 text-[12px] font-medium text-primary-700"
                      title={`${lateCount(cards)} past the ${STAGE_TARGET_DAYS[col.status]}-day target`}
                    >
                      {lateCount(cards)} late
                    </span>
                  )}
                  <span className="rounded-full bg-white px-2 font-mono text-[12px] text-ink-muted">{cards.length}</span>
                </span>
              </div>

              {cards.map((app) => {
                const days = daysSince(app.stageEnteredAt ?? app.updatedAt ?? app.createdAt);
                const health = stageHealth(app.status, days);
                const next = nextStage(app.status);
                const saving = !!pending[app.id];
                const subtitle = [app.candidate.currentTitle, app.candidate.currentCompany].filter(Boolean).join(" at ");
                const score = app.aiMatchScore?.overallScore;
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
                      "group cursor-grab rounded-xl border border-line bg-white p-3 shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-shadow hover:shadow-subtle active:cursor-grabbing",
                      dragId === app.id && "opacity-50",
                      saving && "opacity-70"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink text-[11.5px] font-semibold text-white">
                        {getInitials(app.candidate.fullName)}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <Link href={profileHref(jobId, app)} className="line-clamp-2 break-words text-[14.5px] font-medium leading-snug text-ink hover:underline">
                          {app.candidate.fullName}
                        </Link>
                        <span className="truncate text-[12.5px] text-ink-muted">{subtitle || app.candidate.email}</span>
                      </span>
                      <button
                        type="button"
                        data-menu-trigger
                        onClick={(e) => openMenu(app.id, e.currentTarget)}
                        aria-label={`More actions for ${app.candidate.fullName}`}
                        aria-haspopup="menu"
                        aria-expanded={menuFor?.id === app.id}
                        className="btn btn-ghost btn-sm btn-icon -mr-2 -mt-1.5 shrink-0"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
                      <span
                        className={clsx(
                          "inline-flex items-center gap-1 whitespace-nowrap",
                          health === "overdue"
                            ? "rounded-full bg-primary/[0.08] px-2 py-0.5 font-medium text-primary-700"
                            : health === "due-soon"
                            ? "text-amber-700"
                            : "text-ink-muted"
                        )}
                        title={targetNote(app.status, days)}
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {stageAge(days, app.status)}
                        {health === "overdue" && <span className="sr-only"> (past target)</span>}
                      </span>
                      {score !== undefined && (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-ink-muted" title="How well their CV fits this job, scored by AI">
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className={clsx("font-medium", score >= STRONG_MATCH ? "text-emerald-700" : "text-ink")}>{score}%</span> fit
                        </span>
                      )}
                    </div>

                    {next ? (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => move(app, next.status)}
                        className={clsx(
                          "btn btn-sm mt-3 w-full",
                          next.status === "HIRED" ? "btn-success" : "btn-secondary"
                        )}
                      >
                        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        {next.action}
                        {next.status !== "HIRED" && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                      </button>
                    ) : (
                      <p className="mt-3 flex items-center gap-1.5 text-[13px] font-medium text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Hired
                      </p>
                    )}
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
            className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left"
          >
            <span className="flex flex-col">
              <span className="text-[14px] font-medium text-ink">Not moving forward ({closed.length})</span>
              <span className="text-[12.5px] text-ink-muted">Rejected, withdrew, or hired for another job</span>
            </span>
            <ChevronDown className={clsx("h-4 w-4 shrink-0 text-ink-muted transition-transform", showClosed && "rotate-180")} />
          </button>
          {showClosed && (
            <ul className="divide-y divide-line border-t border-line">
              {closed.map((app) => (
                <li key={app.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface text-[11.5px] font-semibold text-ink-muted">
                    {getInitials(app.candidate.fullName)}
                  </span>
                  <Link href={profileHref(jobId, app)} className="min-w-0 flex-1 truncate text-[14px] text-ink hover:underline">
                    {app.candidate.fullName}
                  </Link>
                  <span className="whitespace-nowrap rounded-full bg-surface px-2.5 py-0.5 text-[12px] text-ink-muted">
                    {CLOSED_LABELS[app.status]}
                  </span>
                  {app.status !== "HIRED_ELSEWHERE" && (
                    <button
                      type="button"
                      onClick={() => move(app, "SCREENING")}
                      disabled={!!pending[app.id]}
                      className="btn btn-secondary btn-sm"
                      title="Put them back into Screening"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reopen
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Card menu, fixed so the board's scroll area can't clip it */}
      {menuFor && (() => {
        const app = visible.find((a) => a.id === menuFor.id);
        if (!app) return null;
        return (
          <div
            ref={menuRef}
            role="menu"
            style={{ top: menuFor.top, left: menuFor.left, width: MENU_WIDTH }}
            className="fixed z-40 rounded-xl border border-line bg-white p-1 shadow-card"
          >
            {(() => {
              const next = nextStage(app.status);
              const prev = prevStage(app.status);
              const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[14px] text-ink hover:bg-surface";
              return (
                <>
                  {next && (
                    <button role="menuitem" type="button" className={item} onClick={() => { setMenuFor(null); move(app, next.status); }}>
                      <ArrowRight className="h-4 w-4 text-ink-muted" aria-hidden="true" /> {next.action}
                    </button>
                  )}
                  {prev && (
                    <button role="menuitem" type="button" className={item} onClick={() => { setMenuFor(null); move(app, prev.status); }}>
                      <RotateCcw className="h-4 w-4 text-ink-muted" aria-hidden="true" /> Back to {prev.label}
                    </button>
                  )}
                </>
              );
            })()}
            <div className="my-1 border-t border-line" />
            <Link
              role="menuitem"
              href={profileHref(jobId, app)}
              className="flex w-full items-center rounded-lg px-3 py-2 text-[14px] text-ink hover:bg-surface"
            >
              Open profile
            </Link>
            {OPEN_STATUSES.includes(app.status) && (
              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setMenuFor(null);
                  setRejecting(app);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[14px] text-primary hover:bg-red-50"
              >
                <UserX className="h-4 w-4" aria-hidden="true" /> Reject
              </button>
            )}
          </div>
        );
      })()}

      {rejecting && (
        <RejectDialog
          applicationId={rejecting.id}
          candidateName={rejecting.candidate.fullName}
          currentStatus={rejecting.status}
          canEmail={!!rejecting.candidate.email}
          onClose={() => setRejecting(null)}
          onDone={onChanged}
        />
      )}

      {/* Hire confirmation */}
      {confirmHire && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="hire-title">
          <button type="button" aria-label="Cancel" className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={() => setConfirmHire(null)} />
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
                className="btn btn-secondary"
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
                className="btn btn-success"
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
