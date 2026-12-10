"use client";

import { useMemo, useState } from "react";
import { clsx } from "clsx";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

/** A local date and time, "YYYY-MM-DDTHH:mm", the same shape `new Date()` reads as local time. */
export type LocalSlot = string;

const FIRST_HOUR = 8;
const LAST_HOUR = 19; // last slot starts at 19:30
const SLOT_MINUTES = 30;
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
// Friday and Saturday are the weekend in Saudi Arabia: still pickable, just shown quieter
const WEEKEND_DAYS = [5, 6];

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

/** "2026-12-14T10:00" → "Mon 14 Dec, 10:00 AM" */
export function formatSlot(slot: LocalSlot): string {
  const [day, time] = slot.split("T");
  const d = new Date(`${day}T00:00`);
  const date = d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  return `${date}, ${formatClock(time)}`;
}

interface SlotPickerProps {
  /** One time (book it) or several (they choose) */
  multiple?: boolean;
  max?: number;
  value: LocalSlot[];
  onChange: (value: LocalSlot[]) => void;
}

/**
 * A month calendar and a grid of half-hour times, instead of the browser's date and time boxes.
 * Pick a day, then tap a time. With `multiple`, each tap adds or removes a time.
 */
export function SlotPicker({ multiple = false, max = 1, value, onChange }: SlotPickerProps) {
  const today = localDay(new Date());
  const [day, setDay] = useState<string>(() => value[0]?.split("T")[0] ?? today);
  const [month, setMonth] = useState<Date>(() => {
    const d = new Date(`${day}T00:00`);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const out: (string | null)[] = Array.from({ length: first.getDay() }, () => null);
    for (let i = 1; i <= daysInMonth; i++) out.push(localDay(new Date(month.getFullYear(), month.getMonth(), i)));
    return out;
  }, [month]);

  const daysWithSlots = new Set(value.map((s) => s.split("T")[0]));
  const now = Date.now();
  const isPast = (slot: LocalSlot) => new Date(slot).getTime() <= now;
  const atStartMonth = month.getFullYear() === new Date().getFullYear() && month.getMonth() === new Date().getMonth();

  const toggle = (slot: LocalSlot) => {
    if (!multiple) return onChange([slot]);
    if (value.includes(slot)) return onChange(value.filter((s) => s !== slot));
    if (value.length >= max) return;
    onChange([...value, slot].sort());
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Calendar */}
        <div className="rounded-xl border border-line p-3">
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
            <span className="text-[13.5px] font-medium text-ink">
              {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
            </span>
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
              return (
                <button
                  key={cell}
                  type="button"
                  disabled={past}
                  onClick={() => setDay(cell)}
                  aria-pressed={selected}
                  aria-label={new Date(`${cell}T00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
                  className={clsx(
                    "relative h-8 rounded-lg text-[13px] transition-colors",
                    selected ? "bg-ink font-medium text-white" : "hover:bg-surface",
                    !selected && (weekend ? "text-ink-soft" : "text-ink"),
                    cell === today && !selected && "font-semibold",
                    past && "cursor-not-allowed opacity-30 hover:bg-transparent"
                  )}
                >
                  {Number(cell.slice(8))}
                  {daysWithSlots.has(cell) && (
                    <span
                      className={clsx("absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full", selected ? "bg-white" : "bg-ink")}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Times for the chosen day */}
        <div className="flex min-h-0 flex-col">
          <p className="mb-2 text-[13px] font-medium text-ink">
            {new Date(`${day}T00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}
          </p>
          <div className="grid max-h-[232px] grid-cols-3 gap-1.5 overflow-y-auto pr-1">
            {TIMES.map((t) => {
              const slot = `${day}T${t}`;
              const on = value.includes(slot);
              const past = isPast(slot);
              const full = multiple && !on && value.length >= max;
              return (
                <button
                  key={t}
                  type="button"
                  disabled={past || full}
                  onClick={() => toggle(slot)}
                  aria-pressed={on}
                  className={clsx(
                    "h-8 rounded-lg border text-[12.5px] transition-colors",
                    on ? "border-ink bg-ink font-medium text-white" : "border-line text-ink hover:border-ink/30",
                    (past || full) && "cursor-not-allowed opacity-30 hover:border-line"
                  )}
                >
                  {formatClock(t)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {multiple && value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Chosen times">
          {value.map((s) => (
            <li key={s} className="inline-flex items-center gap-1 rounded-full bg-surface py-1 pl-3 pr-1 text-[12.5px] text-ink">
              {formatSlot(s)}
              <button
                type="button"
                onClick={() => onChange(value.filter((x) => x !== s))}
                aria-label={`Remove ${formatSlot(s)}`}
                className="grid h-5 w-5 place-items-center rounded-full hover:bg-white"
              >
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
