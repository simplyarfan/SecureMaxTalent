/**
 * Offer working hours are stored as "HH:MM-HH:MM" in 24-hour time, e.g.
 * "09:00-17:00", and shown as "9:00 AM to 5:00 PM".
 */
export const WORKING_HOURS_PATTERN = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;

/** Office hours a new offer starts with. */
export const DEFAULT_WORK_START = "09:00";
export const DEFAULT_WORK_END = "17:00";

const NOON_HOUR = 12;

function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= NOON_HOUR ? "PM" : "AM";
  const hour12 = h % NOON_HOUR === 0 ? NOON_HOUR : h % NOON_HOUR;
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "09:00-17:00" → "9:00 AM to 5:00 PM". Anything else is shown as it is. */
export function formatWorkingHours(value: string): string {
  if (!WORKING_HOURS_PATTERN.test(value)) return value;
  const [start, end] = value.split("-");
  return `${formatTime(start)} to ${formatTime(end)}`;
}

/** Splits a stored value back into its start and end times, falling back to the defaults. */
export function splitWorkingHours(value: string | null | undefined): { start: string; end: string } {
  if (value && WORKING_HOURS_PATTERN.test(value)) {
    const [start, end] = value.split("-");
    return { start, end };
  }
  return { start: DEFAULT_WORK_START, end: DEFAULT_WORK_END };
}
