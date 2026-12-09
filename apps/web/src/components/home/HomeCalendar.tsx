"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { clsx } from "clsx";
import { ChevronLeft, ChevronRight, Video, CheckSquare } from "lucide-react";

import type { CalendarInterview } from "@/app/api/interviews/route";

export interface CalendarTask {
  id: string;
  title: string;
  dueDate: string | null;
  status: string;
}

interface InterviewsResponse {
  success: boolean;
  data: CalendarInterview[];
}

type View = "week" | "month";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// How many entries fit in one month cell before "+N more"
const MONTH_CELL_LIMIT = 2;

const INTERVIEW_TYPE_LABEL: Record<string, string> = {
  PHONE_SCREEN: "Phone screen",
  VIDEO: "Video call",
  ONSITE: "On site",
  TECHNICAL: "Technical",
  CULTURE_FIT: "Culture fit",
  FINAL: "Final round",
};

type CalendarEntry =
  | { kind: "interview"; id: string; time: string; title: string; sub: string; href: string; sortKey: number }
  | { kind: "task"; id: string; time: null; title: string; sub: string; href: string; sortKey: number };

/** Local yyyy-mm-dd for a date, so entries land on the user's own calendar day. */
function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Task due dates are calendar days stored at midnight UTC, so read the UTC parts. */
function taskDayKey(iso: string): string {
  return iso.slice(0, 10);
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Monday of the week that holds this date. */
function startOfWeek(d: Date): Date {
  const day = startOfDay(d);
  const offset = (day.getDay() + 6) % 7;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - offset);
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** The days the grid shows: one week, or the full weeks that cover the month. */
function visibleDays(anchor: Date, view: View): Date[] {
  if (view === "week") {
    const start = startOfWeek(anchor);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  const start = startOfWeek(first);
  const weeks = Math.ceil(((last.getTime() - start.getTime()) / DAY_MS + 1) / 7);
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
}

function rangeLabel(days: Date[], view: View, anchor: Date): string {
  if (view === "month") return anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const first = days[0];
  const last = days[days.length - 1];
  const sameMonth = first.getMonth() === last.getMonth();
  const a = first.toLocaleDateString("en-GB", { day: "numeric", month: sameMonth ? undefined : "short" });
  const b = last.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return `${a} – ${b}`;
}

/** A day cell's entry. Clicking it selects the day; the list beside the grid has the links. */
function EntryPill({ entry, compact }: { entry: CalendarEntry; compact?: boolean }) {
  const isInterview = entry.kind === "interview";
  const tone = isInterview
    ? "bg-ink text-white"
    : "border border-line bg-white text-ink";
  const tip = `${entry.time ? `${entry.time} ` : ""}${entry.title} · ${entry.sub}`;

  // Month cells are small: one line each
  if (compact) {
    return (
      <span
        title={tip}
        className={clsx("flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-[12px] leading-tight transition-colors", tone)}
      >
        {isInterview ? (
          <span className="shrink-0 font-mono text-[11px] text-white/70">{entry.time}</span>
        ) : (
          <CheckSquare className="h-3 w-3 shrink-0 text-ink-muted" aria-hidden="true" />
        )}
        <span className="truncate">{entry.title}</span>
      </span>
    );
  }

  // Week cells have room for time, name and what it is
  return (
    <span
      title={tip}
      className={clsx("flex min-w-0 flex-col gap-0.5 rounded-lg px-2 py-1.5 text-[12.5px] leading-tight transition-colors", tone)}
    >
      <span className={clsx("flex items-center gap-1 font-mono text-[11px]", isInterview ? "text-white/65" : "text-ink-muted")}>
        {isInterview ? entry.time : <><CheckSquare className="h-3 w-3" aria-hidden="true" /> Due</>}
      </span>
      <span className="truncate font-medium">{entry.title}</span>
      <span className={clsx("truncate text-[11.5px]", isInterview ? "text-white/65" : "text-ink-muted")}>{entry.sub}</span>
    </span>
  );
}

interface HomeCalendarProps {
  tasks: CalendarTask[];
}

/** Interviews and task due dates on a week or month grid. */
export function HomeCalendar({ tasks }: HomeCalendarProps) {
  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState<Date | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  // Set "today" on the client so the grid follows the user's own clock
  useEffect(() => {
    const now = new Date();
    setAnchor(now);
    setSelected(dayKey(now));
  }, []);

  const days = useMemo(() => (anchor ? visibleDays(anchor, view) : []), [anchor, view]);
  const from = days[0];
  const to = days.length ? addDays(days[days.length - 1], 1) : undefined;

  const { data, isLoading } = useSWR<InterviewsResponse>(
    from && to ? `/api/interviews?from=${from.toISOString()}&to=${to.toISOString()}` : null
  );

  // Group everything by day
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    const push = (key: string, entry: CalendarEntry) => {
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    };
    for (const iv of data?.data ?? []) {
      const at = new Date(iv.scheduledAt);
      push(dayKey(at), {
        kind: "interview",
        id: iv.id,
        time: at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
        title: iv.candidateName,
        sub: `${INTERVIEW_TYPE_LABEL[iv.type] ?? "Interview"}, ${iv.jobTitle}`,
        href: iv.profilePath,
        sortKey: at.getTime(),
      });
    }
    for (const t of tasks) {
      if (!t.dueDate || t.status === "COMPLETED" || t.status === "CANCELLED") continue;
      push(taskDayKey(t.dueDate), {
        kind: "task",
        id: t.id,
        time: null,
        title: t.title,
        sub: "Task due",
        href: "/dashboard/tasks",
        // Tasks sit after the day's interviews
        sortKey: Number.MAX_SAFE_INTEGER,
      });
    }
    map.forEach((list) => list.sort((a, b) => a.sortKey - b.sortKey));
    return map;
  }, [data, tasks]);

  const todayKey = anchor ? dayKey(new Date()) : "";
  const selectedEntries = selected ? byDay.get(selected) ?? [] : [];
  const selectedDate = selected ? new Date(`${selected}T00:00:00`) : null;

  const move = (dir: -1 | 1) => {
    if (!anchor) return;
    setAnchor(
      view === "week" ? addDays(anchor, dir * 7) : new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1)
    );
  };

  const goToday = () => {
    const now = new Date();
    setAnchor(now);
    setSelected(dayKey(now));
  };

  return (
    <section className="rounded-2xl border border-line bg-white p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">Calendar</h2>
          <p className="text-[13px] text-ink-muted">Interviews and tasks due, by day.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Calendar view" className="segmented">
            {(["week", "month"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className="segmented-item capitalize"
              >
                {v}
              </button>
            ))}
          </div>
          <button type="button" onClick={goToday} className="btn btn-secondary btn-sm">
            Today
          </button>
          <div className="flex items-center">
            <button type="button" onClick={() => move(-1)} className="btn btn-ghost btn-sm btn-icon" aria-label={`Previous ${view}`}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => move(1)} className="btn btn-ghost btn-sm btn-icon" aria-label={`Next ${view}`}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <span className="min-w-[150px] text-[14px] font-medium text-ink">
            {anchor ? rangeLabel(days, view, anchor) : " "}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
        {/* Grid */}
        <div className={clsx("overflow-hidden rounded-xl border border-line", isLoading && "opacity-70")}>
          <div className="grid grid-cols-7 border-b border-line bg-surface">
            {WEEKDAYS.map((d) => (
              <div key={d} className="px-2 py-2 text-center font-mono text-[11px] uppercase text-ink-muted">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d, i) => {
              const key = dayKey(d);
              const entries = byDay.get(key) ?? [];
              const inMonth = view === "week" || (anchor && d.getMonth() === anchor.getMonth());
              const isToday = key === todayKey;
              const isSelected = key === selected;
              const limit = view === "week" ? entries.length : MONTH_CELL_LIMIT;
              return (
                <div
                  key={key}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelected(key)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelected(key);
                    }
                  }}
                  aria-label={`${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, ${entries.length} ${entries.length === 1 ? "item" : "items"}`}
                  aria-pressed={isSelected}
                  className={clsx(
                    "flex cursor-pointer flex-col gap-1 border-line p-1.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/30",
                    view === "week" ? "min-h-[168px]" : "min-h-[96px]",
                    i % 7 !== 6 && "border-r",
                    i < days.length - 7 && "border-b",
                    isSelected ? "bg-black/[0.035]" : "hover:bg-black/[0.02]",
                    !inMonth && "bg-surface/60"
                  )}
                >
                  <span
                    className={clsx(
                      "grid h-6 w-6 place-items-center self-start rounded-full text-[12.5px] tabular-nums",
                      isToday ? "bg-primary font-semibold text-white" : inMonth ? "text-ink" : "text-ink-muted/60"
                    )}
                  >
                    {d.getDate()}
                  </span>
                  {entries.slice(0, limit).map((entry) => (
                    <EntryPill key={`${entry.kind}-${entry.id}`} entry={entry} compact={view === "month"} />
                  ))}
                  {entries.length > limit && (
                    <span className="px-1.5 text-[11.5px] font-medium text-ink-muted">+{entries.length - limit} more</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected day */}
        <aside className="flex flex-col gap-3">
          <div>
            <p className="font-mono text-[11.5px] uppercase text-ink-muted">
              {selectedDate && selected === todayKey ? "Today" : "Selected day"}
            </p>
            <p className="text-[15px] font-semibold text-ink">
              {selectedDate ? selectedDate.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : " "}
            </p>
          </div>
          {selectedEntries.length === 0 ? (
            <p className="rounded-xl bg-surface px-4 py-5 text-center text-[13.5px] text-ink-muted">Nothing on this day.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {selectedEntries.map((entry) => (
                <li key={`${entry.kind}-${entry.id}`}>
                  <Link
                    href={entry.href}
                    className="flex items-start gap-3 rounded-xl border border-line p-3 transition-colors hover:border-ink/20"
                  >
                    <span
                      className={clsx(
                        "grid h-8 w-8 shrink-0 place-items-center rounded-lg",
                        entry.kind === "interview" ? "bg-ink text-white" : "bg-surface text-ink-muted"
                      )}
                    >
                      {entry.kind === "interview" ? <Video className="h-4 w-4" /> : <CheckSquare className="h-4 w-4" />}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-[14px] font-medium text-ink">{entry.title}</span>
                      <span className="text-[12.5px] text-ink-muted">
                        {entry.time ? `${entry.time} · ` : ""}
                        {entry.sub}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-2 text-[12px] text-ink-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-ink" /> Interview
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] border border-line bg-white" /> Task due
            </span>
          </div>
        </aside>
      </div>
    </section>
  );
}
