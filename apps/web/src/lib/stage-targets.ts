// How long a candidate should sit in each open stage before someone acts.
// Shared by the pipeline board, the jobs list and the home "needs attention" list.

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Target days per open stage. Past this, the card is flagged as waiting too long. */
export const STAGE_TARGET_DAYS: Readonly<Record<string, number>> = {
  NEW: 3,
  SCREENING: 5,
  INTERVIEW: 7,
  OFFER: 5,
};

/** Activity actions written when an application changes stage start with this. */
export const STAGE_CHANGE_ACTION_PREFIX = "STATUS_CHANGED_TO_";

export type StageHealth = "on-track" | "due-soon" | "overdue" | "none";

/** Share of the target after which a card shows as "due soon". */
const DUE_SOON_RATIO = 0.7;

export function daysBetween(from: Date | string, now: Date = new Date()): number {
  const start = typeof from === "string" ? new Date(from) : from;
  return Math.max(0, Math.floor((now.getTime() - start.getTime()) / DAY_MS));
}

/** When the application entered its current stage: last stage change, else when it was created. */
export function stageEnteredAt(createdAt: Date | string, lastStageChange?: Date | string | null): string {
  const value = lastStageChange ?? createdAt;
  return (typeof value === "string" ? new Date(value) : value).toISOString();
}

export function stageHealth(status: string, daysInStage: number): StageHealth {
  const target = STAGE_TARGET_DAYS[status];
  if (target === undefined) return "none";
  if (daysInStage > target) return "overdue";
  if (daysInStage >= Math.ceil(target * DUE_SOON_RATIO)) return "due-soon";
  return "on-track";
}

/** Days past the target, 0 when on track or the stage has no target. */
export function daysOverTarget(status: string, daysInStage: number): number {
  const target = STAGE_TARGET_DAYS[status];
  return target === undefined ? 0 : Math.max(0, daysInStage - target);
}
