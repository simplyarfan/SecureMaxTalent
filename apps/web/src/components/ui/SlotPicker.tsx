"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { clsx } from "clsx";
import { AlertTriangle, ChevronLeft, ChevronRight, X } from "lucide-react";

/** A local date and time, "YYYY-MM-DDTHH:mm", the same shape `new Date()` reads as local time. */
export type LocalSlot = string;

const FIRST_HOUR = 8;
const LAST_HOUR = 19; // last slot starts at 19:30
const DAY_END_HOUR = 20; // the day view runs to 8 PM
const SLOT_MINUTES = 30;
const HOUR_PX = 30;
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
// Friday and Saturday are the weekend in Saudi Arabia: still pickable, just shown quieter
const WEEKEND_DAYS = [5, 6];
// Free and working-elsewhere don't block a slot
const NOT_BUSY = ["free", "workingElsewhere"];

const pad = (n: number) => String(n).padStart(2, "0");
export const localDay = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const TIMES: string[] = (() => {
  const out: string[] = [];
  for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) {
    for (let m = 0; m < 60; m += SLOT_MINUTES) out.push(`${pad(h)}:${pad(m)}`);
  }
  return out;
})();

/** "14:30" → "2:30 PM" */
export function formatClock(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${pad(m)} ${suffix}`;
}

const clockOf = (d: Date) => formatClock(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
const dayLabel = (day: string, opts: Intl.DateTimeFormatOptions) => new Date(`${day}T00:00`).toLocaleDateString(undefined, opts);

/** "2026-12-14T10:00" → "Mon, Dec 14, 10:00 AM" */
export function formatSlot(slot: LocalSlot): string {
  const [day, time] = slot.split("T");
  return `${dayLabel(day, { weekday: "short", day: "numeric", month: "short" })}, ${formatClock(time)}`;
}

interface CalendarEvent {
  subject: string;
  start: string;
  end: string;
  isAllDay: boolean;
  showAs: string;
}

interface CalendarDayResponse {
  success: boolean;
  data?: { connected: boolean; events: CalendarEvent[]; unavailable?: boolean };
}

/** The meeting a slot of this length would run into, if any. */
function clashFor(slot: LocalSlot, durationMinutes: number, events: CalendarEvent[]): CalendarEvent | undefined {
  const start = new Date(slot).getTime();
  const end = start + durationMinutes * 60 * 1000;
  return events.find(
    (e) => !NOT_BUSY.includes(e.showAs) && new Date(e.start).getTime() < end && new Date(e.end).getTime() > start
  );
}

interface SlotPickerProps {
  /** One time (book it) or several (they choose) */
  multiple?: boolean;
  max?: number;
  value: LocalSlot[];
  onChange: (value: LocalSlot[]) => void;
  /** Interview length, to spot clashes with the interviewer's meetings */
  durationMinutes: number;
}

/**
 * A month calendar, half-hour times, and the interviewer's own day from Outlook beside them.
 * Pick a day, then tap a time. With `multiple`, taps add or remove times on any number of days.
 */
export function SlotPicker({ multiple = false, max = 1, value, onChange, durationMinutes }: SlotPickerProps) {
  const today = localDay(new Date());
  const [day, setDay] = useState<string>(() => value[0]?.split("T")[0] ?? today);
  const [month, setMonth] = useState<Date>(() => {
    const d = new Date(`${day}T00:00`);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  // The interviewer's meetings for the chosen day, in their local day
  const dayStart = new Date(`${day}T00:00`);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const { data: cal, isLoading: calLoading } = useSWR<CalendarDayResponse>(
    `/api/calendar/day?from=${encodeURIComponent(dayStart.toISOString())}&to=${encodeURIComponent(dayEnd.toISOString())}`,
    { revalidateOnFocus: false, dedupingInterval: 60_000 }
  );
  const events = cal?.data?.events ?? [];
  const timed = events.filter((e) => !e.isAllDay);
  const allDay = events.filter((e) => e.isAllDay);

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const out: (string | null)[] = Array.from({ length: first.getDay() }, () => null);
    for (let i = 1; i <= daysInMonth; i++) out.push(localDay(new Date(month.getFullYear(), month.getMonth(), i)));
    return out;
  }, [month]);

  const perDay = value.reduce<Record<string, LocalSlot[]>>((acc, s) => {
    const d = s.split("T")[0];
    (acc[d] ??= []).push(s);
    return acc;
  }, {});
  const now = Date.now();
  const atStartMonth = month.getFullYear() === new Date().getFullYear() && month.getMonth() === new Date().getMonth();
  const full = multiple && value.length >= max;

  const toggle = (slot: LocalSlot) => {
    if (!multiple) return onChange([slot]);
    if (value.includes(slot)) return onChange(value.filter((s) => s !== slot));
    if (full) return;
    onChange([...value, slot].sort());
  };

  // Day view geometry: minutes from FIRST_HOUR → pixels
  const span = (DAY_END_HOUR - FIRST_HOUR) * 60;
  const place = (start: Date, end: Date) => {
    const from = Math.max(0, (start.getTime() - dayStart.getTime()) / 60000 - FIRST_HOUR * 60);
    const to = Math.min(span, (end.getTime() - dayStart.getTime()) / 60000 - FIRST_HOUR * 60);
    return to <= from ? null : { top: (from / 60) * HOUR_PX, height: Math.max(((to - from) / 60) * HOUR_PX, 14) };
  };
  const pickedToday = perDay[day] ?? [];

  return (
    <div className="flex flex-col gap-3">
      {multiple && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-surface px-3 py-2 text-[13px]">
          <span className="text-ink">
            Pick up to {max} times, on as many days as you like. Tap a day, then its times.
          </span>
          <span className={clsx("font-medium", full ? "text-ink" : "text-ink-muted")}>
            {value.length} of {max} picked
            {Object.keys(perDay).length > 1 ? ` · ${Object.keys(perDay).length} days` : ""}
          </span>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.9fr)]">
        {/* Month */}
        <div className="self-start rounded-xl border border-line p-3">
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              disabled={atStartMonth}
              aria-label="Previous month"
              className="btn btn-ghost btn-sm btn-icon disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-[13.5px] font-medium text-ink">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>
            <button
              type="button"
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              aria-label="Next month"
              className="btn btn-ghost btn-sm btn-icon"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {WEEKDAYS.map((w) => (
              <span key={w} className="pb-1 text-[11px] font-medium text-ink-soft">
                {w}
              </span>
            ))}
            {cells.map((cell, i) => {
              if (!cell) return <span key={`blank-${i}`} />;
              const past = cell < today;
              const selected = cell === day;
              const weekend = WEEKEND_DAYS.includes(new Date(`${cell}T00:00`).getDay());
              const count = perDay[cell]?.length ?? 0;
              return (
                <button
                  key={cell}
                  type="button"
                  disabled={past}
                  onClick={() => setDay(cell)}
                  aria-pressed={selected}
                  aria-label={`${dayLabel(cell, { weekday: "long", day: "numeric", month: "long" })}${count ? `, ${count} picked` : ""}`}
                  className={clsx(
                    "relative h-8 rounded-lg text-[13px] transition-colors",
                    selected ? "bg-ink font-medium text-white" : "hover:bg-surface",
                    !selected && (weekend ? "text-ink-soft" : "text-ink"),
                    cell === today && !selected && "font-semibold",
                    past && "cursor-not-allowed opacity-30 hover:bg-transparent"
                  )}
                >
                  {Number(cell.slice(8))}
                  {count > 0 &&
                    (multiple ? (
                      <span
                        className={clsx(
                          "absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-semibold",
                          selected ? "bg-white text-ink ring-1 ring-ink" : "bg-ink text-white"
                        )}
                        aria-hidden="true"
                      >
                        {count}
                      </span>
                    ) : (
                      <span
                        className={clsx("absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full", selected ? "bg-white" : "bg-ink")}
                        aria-hidden="true"
                      />
                    ))}
                </button>
              );
            })}
          </div>
        </div>

        {/* Times for the chosen day */}
        <div className="flex min-h-0 flex-col">
          <p className="mb-2 text-[13px] font-medium text-ink">{dayLabel(day, { weekday: "long", day: "numeric", month: "short" })}</p>
          <div className="grid max-h-[300px] grid-cols-2 gap-1.5 overflow-y-auto pr-1">
            {TIMES.map((t) => {
              const slot = `${day}T${t}`;
              const on = value.includes(slot);
              const past = new Date(slot).getTime() <= now;
              const blocked = full && !on;
              const clash = clashFor(slot, durationMinutes, timed);
              return (
                <button
                  key={t}
                  type="button"
                  disabled={past || blocked}
                  onClick={() => toggle(slot)}
                  aria-pressed={on}
                  title={clash ? `Clashes with "${clash.subject}"` : undefined}
                  className={clsx(
                    "flex h-8 items-center justify-center gap-1 rounded-lg border text-[12.5px] transition-colors",
                    on
                      ? clash
                        ? "border-amber-600 bg-amber-600 font-medium text-white"
                        : "border-ink bg-ink font-medium text-white"
                      : clash
                      ? "border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-500"
                      : "border-line text-ink hover:border-ink/30",
                    (past || blocked) && "cursor-not-allowed opacity-30"
                  )}
                >
                  {clash && <AlertTriangle className="h-3 w-3" aria-hidden="true" />}
                  {formatClock(t)}
                  {clash && <span className="sr-only">, clashes with {clash.subject}</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* The interviewer's own day */}
        <div className="flex min-h-0 flex-col">
          <p className="mb-2 text-[13px] font-medium text-ink">Your calendar</p>
          {cal?.data && !cal.data.connected ? (
            <p className="rounded-xl border border-dashed border-line p-3 text-[12.5px] text-ink-muted">
              Connect Microsoft in Settings to see your meetings here.
            </p>
          ) : cal?.data?.unavailable ? (
            <p className="rounded-xl border border-dashed border-line p-3 text-[12.5px] text-ink-muted">
              Couldn&apos;t read your Outlook calendar right now.
            </p>
          ) : (
            <div className="rounded-xl border border-line">
              {allDay.length > 0 && (
                <ul className="border-b border-line px-2 py-1.5">
                  {allDay.map((e, i) => (
                    <li key={i} className="truncate text-[11.5px] text-ink-muted">
                      All day: {e.subject}
                    </li>
                  ))}
                </ul>
              )}
              <div className="max-h-[300px] overflow-y-auto">
                <div className="relative my-2.5 ml-11 mr-1" style={{ height: (span / 60) * HOUR_PX }}>
                  {Array.from({ length: DAY_END_HOUR - FIRST_HOUR + 1 }, (_, i) => (
                    <div key={i} className="absolute inset-x-0 border-t border-line" style={{ top: i * HOUR_PX }}>
                      <span className="absolute -left-11 -top-2 w-10 pr-1 text-right text-[10.5px] text-ink-soft">
                        {formatClock(`${pad(FIRST_HOUR + i)}:00`).replace(":00", "")}
                      </span>
                    </div>
                  ))}
                  {timed.map((e, i) => {
                    const box = place(new Date(e.start), new Date(e.end));
                    if (!box) return null;
                    const free = NOT_BUSY.includes(e.showAs);
                    return (
                      <div
                        key={i}
                        className={clsx(
                          "absolute inset-x-0 overflow-hidden rounded-md px-1.5 py-0.5 text-[11px] leading-tight",
                          free ? "border border-dashed border-line bg-white text-ink-muted" : "bg-surface text-ink ring-1 ring-line"
                        )}
                        style={box}
                        title={`${e.subject}, ${clockOf(new Date(e.start))} to ${clockOf(new Date(e.end))}`}
                      >
                        <span className="block truncate font-medium">{e.subject}</span>
                      </div>
                    );
                  })}
                  {pickedToday.map((s) => {
                    const start = new Date(s);
                    const box = place(start, new Date(start.getTime() + durationMinutes * 60 * 1000));
                    if (!box) return null;
                    return (
                      <div
                        key={s}
                        className="absolute inset-x-1 overflow-hidden rounded-md border-2 border-ink bg-ink/10 px-1.5 py-0.5 text-[11px] font-medium leading-tight text-ink"
                        style={box}
                      >
                        Interview · {formatClock(s.split("T")[1])}
                      </div>
                    );
                  })}
                </div>
              </div>
              {calLoading && <p className="border-t border-line px-2 py-1.5 text-[11.5px] text-ink-muted">Loading your meetings…</p>}
              {!calLoading && timed.length === 0 && allDay.length === 0 && (
                <p className="border-t border-line px-2 py-1.5 text-[11.5px] text-ink-muted">No meetings this day.</p>
              )}
            </div>
          )}
        </div>
      </div>

      {multiple && value.length > 0 && (
        <div className="flex flex-col gap-1.5" aria-label="Chosen times">
          {Object.entries(perDay).map(([d, slots]) => (
            <div key={d} className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDay(d)}
                className="w-[92px] shrink-0 text-left text-[12.5px] font-medium text-ink hover:underline"
              >
                {dayLabel(d, { weekday: "short", day: "numeric", month: "short" })}
              </button>
              {slots.map((s) => (
                <span key={s} className="inline-flex items-center gap-1 rounded-full bg-surface py-1 pl-3 pr-1 text-[12.5px] text-ink">
                  {formatClock(s.split("T")[1])}
                  <button
                    type="button"
                    onClick={() => onChange(value.filter((x) => x !== s))}
                    aria-label={`Remove ${formatSlot(s)}`}
                    className="grid h-5 w-5 place-items-center rounded-full hover:bg-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
