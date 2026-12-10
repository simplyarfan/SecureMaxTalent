// Candidate self-scheduling: the recruiter offers a few times, the candidate books one in the portal.

export const MIN_PROPOSAL_SLOTS = 2;
export const MAX_PROPOSAL_SLOTS = 8;
export const MAX_PROPOSAL_MESSAGE = 1000;
export const PROPOSAL_DURATIONS = [30, 45, 60, 90] as const;
/** Slots closer than this to now can't be offered or booked. */
export const MIN_LEAD_MINUTES = 60;
const MINUTE_MS = 60 * 1000;

export const PROPOSAL_STATUS = { PENDING: "PENDING", BOOKED: "BOOKED", CANCELLED: "CANCELLED" } as const;
export type ProposalStatus = (typeof PROPOSAL_STATUS)[keyof typeof PROPOSAL_STATUS];

/** Application stages where offering times makes sense. */
export const PROPOSABLE_STATUSES = ["NEW", "SCREENING", "INTERVIEW"];

export interface ProposalInput {
  type: "VIDEO" | "PHONE_SCREEN" | "ONSITE";
  durationMinutes: number;
  slots: string[];
  location: string | null;
  meetingUrl: string | null;
  message: string | null;
}

const TYPES: ProposalInput["type"][] = ["VIDEO", "PHONE_SCREEN", "ONSITE"];

type Result = { ok: true; value: ProposalInput } | { ok: false; error: string };

function optionalText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

export function validateProposalInput(body: unknown, now: Date = new Date()): Result {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request" };
  const b = body as Record<string, unknown>;

  const type = TYPES.includes(b.type as ProposalInput["type"]) ? (b.type as ProposalInput["type"]) : null;
  if (!type) return { ok: false, error: "Pick a video, phone or in-person interview" };

  const durationMinutes = Number(b.durationMinutes);
  if (!(PROPOSAL_DURATIONS as readonly number[]).includes(durationMinutes)) {
    return { ok: false, error: "Pick a length of 30, 45, 60 or 90 minutes" };
  }

  if (!Array.isArray(b.slots)) return { ok: false, error: "Add the times you can do" };
  const earliest = now.getTime() + MIN_LEAD_MINUTES * MINUTE_MS;
  const times = new Set<number>();
  for (const raw of b.slots) {
    const t = typeof raw === "string" ? new Date(raw).getTime() : NaN;
    if (Number.isNaN(t)) return { ok: false, error: "One of the times isn't a valid date" };
    if (t < earliest) return { ok: false, error: `Times must be at least ${MIN_LEAD_MINUTES} minutes from now` };
    times.add(t);
  }
  if (times.size < MIN_PROPOSAL_SLOTS) return { ok: false, error: `Offer at least ${MIN_PROPOSAL_SLOTS} different times` };
  if (times.size > MAX_PROPOSAL_SLOTS) return { ok: false, error: `Offer ${MAX_PROPOSAL_SLOTS} times or fewer` };
  const sorted = [...times].sort((a, b2) => a - b2);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] < durationMinutes * MINUTE_MS) {
      return { ok: false, error: "Two of the times overlap. Space them at least one interview apart." };
    }
  }

  const location = optionalText(b.location, 300);
  if (type === "ONSITE" && !location) return { ok: false, error: "Add where the in-person interview is" };
  const meetingUrl = optionalText(b.meetingUrl, 500);
  if (meetingUrl && !/^https:\/\//i.test(meetingUrl)) return { ok: false, error: "Meeting links must start with https://" };

  return {
    ok: true,
    value: {
      type,
      durationMinutes,
      slots: sorted.map((t) => new Date(t).toISOString()),
      location: type === "ONSITE" ? location : null,
      meetingUrl: type === "VIDEO" ? meetingUrl : null,
      message: optionalText(b.message, MAX_PROPOSAL_MESSAGE),
    },
  };
}

/** The stored slots still open for booking. */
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

/** Activity logged once the HR team has emailed the invite for a candidate-booked interview. */
export const INVITE_SENT_ACTION = "interview_invite_sent";
