import type { ApplicationStatus } from "@prisma/client";

// Mirrors apps/web/src/lib/interview-proposals.ts for the candidate side of self-scheduling.

/** Slots closer than this to now can't be booked. */
export const MIN_LEAD_MINUTES = 60;
const MINUTE_MS = 60 * 1000;

export const PROPOSAL_STATUS = { PENDING: "PENDING", BOOKED: "BOOKED", CANCELLED: "CANCELLED" } as const;

/** Application stages where a booking still makes sense. */
export const BOOKABLE_STATUSES: ApplicationStatus[] = ["NEW", "SCREENING", "INTERVIEW"];

export function openSlots(slots: unknown, now: Date = new Date()): string[] {
  if (!Array.isArray(slots)) return [];
  const earliest = now.getTime() + MIN_LEAD_MINUTES * MINUTE_MS;
  return slots.filter((s): s is string => typeof s === "string" && new Date(s).getTime() >= earliest);
}

/** True when [aStart, aStart+aMin) and [bStart, bStart+bMin) overlap. */
export function overlaps(aStart: Date, aMinutes: number, bStart: Date, bMinutes: number): boolean {
  const aEnd = aStart.getTime() + aMinutes * MINUTE_MS;
  const bEnd = bStart.getTime() + bMinutes * MINUTE_MS;
  return aStart.getTime() < bEnd && bStart.getTime() < aEnd;
}
