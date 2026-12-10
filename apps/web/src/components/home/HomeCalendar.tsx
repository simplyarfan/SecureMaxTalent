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

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// Most entries listed under the calendar for the chosen day
const DAY_LIST_LIMIT = 4;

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

/** The full weeks (Monday first) that cover the month holding this date. */
function monthDays(anchor: Date): Date[] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  const start = startOfWeek(first);
  const weeks = Math.ceil(((last.getTime() - start.getTime()) / DAY_MS + 1) / 7);
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
}

interface HomeCalendarProps {
  tasks: CalendarTask[];
}

/**
 * A small month calendar for the home page. Dots mark days with interviews
 * (filled) or tasks due (outlined); the chosen day's items are listed below.
 */
export function HomeCalendar({ tasks }: HomeCalendarProps) {
  const [anchor, setAnchor] = useState<Date | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  // Set "today" on the client so the grid follows the user's own clock
  useEffect(() => {
    const now = new Date();
    setAnchor(now);
    setSelected(dayKey(now));
  }, []);

  const days = useMemo(() => (anchor ? monthDays(anchor) : []), [anchor]);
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
    setAnchor(new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1));
  };

  const goToday = () => {
    const now = new Date();
    setAnchor(now);
    setSelected(dayKey(now));
  };

  return (
    <section className="rounded-2xl border border-line bg-white p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">
          {anchor ? anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : "Calendar"}
        </h2>
        <div className="flex items-center gap-1">
          <button type="button" onClick={goToday} className="btn btn-secondary btn-sm">
            Today
          </button>
          <button type="button" onClick={() => move(-1)} className="btn btn-ghost btn-sm btn-icon" aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => move(1)} className="btn btn-ghost btn-sm btn-icon" aria-label="Next month">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className={clsx("transition-opacity", isLoading && "opacity-70")}>
        <div className="grid grid-cols-7">
          {WEEKDAYS.map((d) => (
            <span key={d} className="pb-1.5 text-center font-mono text-[10.5px] uppercase text-ink-muted">
              {d.slice(0, 1)}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {days.map((d) => {
            const key = dayKey(d);
            const entries = byDay.get(key) ?? [];
            const hasInterview = entries.some((e) => e.kind === "interview");
            const hasTask = entries.some((e) => e.kind === "task");
            const inMonth = anchor ? d.getMonth() === anchor.getMonth() : true;
            const isToday = key === todayKey;
            const isSelected = key === selected;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelected(key)}
                aria-label={`${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, ${entries.length} ${entries.length === 1 ? "item" : "items"}`}
                aria-pressed={isSelected}
                className="group flex h-10 flex-col items-center justify-center gap-0.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
              >
                <span
                  className={clsx(
                    "grid h-7 w-7 place-items-center rounded-full text-[13px] tabular-nums transition-colors",
                    isToday
                      ? "bg-primary font-semibold text-white"
                      : isSelected
                        ? "bg-ink font-medium text-white"
                        : inMonth
                          ? "text-ink group-hover:bg-black/[0.05]"
                          : "text-ink-muted/50 group-hover:bg-black/[0.04]",
                    isToday && isSelected && "ring-2 ring-primary/25"
                  )}
                >
                  {d.getDate()}
                </span>
                <span className="flex h-1 items-center gap-0.5" aria-hidden="true">
                  {hasInterview && <span className="h-1 w-1 rounded-full bg-ink" />}
                  {hasTask && <span className="h-1 w-1 rounded-full border border-ink-muted" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* The chosen day */}
      <div className="mt-4 border-t border-line pt-4">
        <p className="mb-2 text-[13px] font-medium text-ink-muted">
          {selectedDate && selected === todayKey
            ? "Today"
            : selectedDate?.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) ?? " "}
        </p>
        {selectedEntries.length === 0 ? (
          <p className="text-[13.5px] text-ink-muted">Nothing on this day.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {selectedEntries.slice(0, DAY_LIST_LIMIT).map((entry) => (
              <li key={`${entry.kind}-${entry.id}`}>
                <Link
                  href={entry.href}
                  className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-surface"
                >
                  <span
                    className={clsx(
                      "grid h-7 w-7 shrink-0 place-items-center rounded-md",
                      entry.kind === "interview" ? "bg-ink text-white" : "bg-surface text-ink-muted"
                    )}
                  >
                    {entry.kind === "interview" ? <Video className="h-3.5 w-3.5" /> : <CheckSquare className="h-3.5 w-3.5" />}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-[13.5px] font-medium text-ink">{entry.title}</span>
                    <span className="truncate text-[12px] text-ink-muted">
                      {entry.time ? `${entry.time} · ` : ""}
                      {entry.sub}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
            {selectedEntries.length > DAY_LIST_LIMIT && (
              <li className="pt-1 text-[12.5px] text-ink-muted">+{selectedEntries.length - DAY_LIST_LIMIT} more</li>
            )}
          </ul>
        )}
      </div>
    </section>
  );
}
