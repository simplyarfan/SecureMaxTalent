/**
 * Interview scorecards: each interviewer rates set criteria and gives an overall
 * recommendation. Stored in Interview.feedback as JSON, with Interview.rating set to
 * the recommendation's score so lists can sort by it.
 *
 * Feedback is blind: someone who still owes feedback on an application can't see
 * anyone else's scores for it until they submit their own.
 */

export const SCORE_MIN = 1;
export const SCORE_MAX = 4;
export const MAX_CRITERIA = 12;
export const MAX_CRITERION_NAME = 80;
export const MAX_NOTES = 5000;

export const DEFAULT_CRITERIA = ["Technical skills", "Problem solving", "Communication", "Team fit"] as const;

export const SCORE_LABELS: Record<number, string> = {
  1: "Weak",
  2: "Mixed",
  3: "Good",
  4: "Excellent",
};

export const RECOMMENDATIONS = ["STRONG_NO", "NO", "YES", "STRONG_YES"] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number];

export const RECOMMENDATION_LABELS: Record<Recommendation, string> = {
  STRONG_NO: "Strong no",
  NO: "No",
  YES: "Yes",
  STRONG_YES: "Strong yes",
};

/** Overall 1–4 score for a recommendation, stored in Interview.rating */
export function recommendationScore(rec: Recommendation): number {
  return RECOMMENDATIONS.indexOf(rec) + 1;
}

export interface CriterionScore {
  name: string;
  score: number;
}

export interface Scorecard {
  version: 1;
  recommendation: Recommendation;
  criteria: CriterionScore[];
  notes: string;
  submittedAt: string;
  submittedById: string;
}

export type ScorecardInputResult =
  | { ok: true; value: Omit<Scorecard, "version" | "submittedAt" | "submittedById"> }
  | { ok: false; error: string };

function isRecommendation(value: unknown): value is Recommendation {
  return typeof value === "string" && (RECOMMENDATIONS as readonly string[]).includes(value);
}

/** Checks a submitted scorecard body and returns a clean copy */
export function validateScorecardInput(body: unknown): ScorecardInputResult {
  if (!body || typeof body !== "object") return { ok: false, error: "Missing scorecard" };
  const { recommendation, criteria, notes } = body as Record<string, unknown>;

  if (!isRecommendation(recommendation)) {
    return { ok: false, error: "Choose an overall recommendation" };
  }
  if (!Array.isArray(criteria) || criteria.length === 0) {
    return { ok: false, error: "Rate at least one criterion" };
  }
  if (criteria.length > MAX_CRITERIA) {
    return { ok: false, error: `Use ${MAX_CRITERIA} criteria or fewer` };
  }

  const clean: CriterionScore[] = [];
  for (const item of criteria) {
    if (!item || typeof item !== "object") return { ok: false, error: "Invalid criterion" };
    const { name, score } = item as Record<string, unknown>;
    if (typeof name !== "string" || !name.trim() || name.trim().length > MAX_CRITERION_NAME) {
      return { ok: false, error: "Each criterion needs a short name" };
    }
    if (typeof score !== "number" || !Number.isInteger(score) || score < SCORE_MIN || score > SCORE_MAX) {
      return { ok: false, error: `Scores must be whole numbers from ${SCORE_MIN} to ${SCORE_MAX}` };
    }
    clean.push({ name: name.trim(), score });
  }

  if (notes !== undefined && typeof notes !== "string") return { ok: false, error: "Notes must be text" };
  const cleanNotes = (notes ?? "").trim();
  if (cleanNotes.length > MAX_NOTES) return { ok: false, error: "Notes are too long" };

  return { ok: true, value: { recommendation, criteria: clean, notes: cleanNotes } };
}

/** Reads a stored feedback JSON value; anything that isn't a version-1 scorecard is null */
export function parseScorecard(value: unknown): Scorecard | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (v.version !== 1 || !isRecommendation(v.recommendation) || !Array.isArray(v.criteria)) return null;
  return value as Scorecard;
}

export interface FeedbackInterview {
  id: string;
  interviewerId: string;
  feedback: unknown;
}

/** True when this user has an interview on the application and hasn't submitted its scorecard */
export function owesFeedback(interviews: FeedbackInterview[], userId: string): boolean {
  return interviews.some((iv) => iv.interviewerId === userId && !parseScorecard(iv.feedback));
}

/**
 * What a user may see of an application's scorecards. Their own are always visible;
 * other people's stay hidden while the user still owes feedback.
 */
export function visibleScorecards(
  interviews: FeedbackInterview[],
  userId: string
): { interviewId: string; scorecard: Scorecard | null; hidden: boolean }[] {
  const blind = owesFeedback(interviews, userId);
  return interviews.map((iv) => {
    const scorecard = parseScorecard(iv.feedback);
    const hidden = blind && iv.interviewerId !== userId && scorecard !== null;
    return { interviewId: iv.id, scorecard: hidden ? null : scorecard, hidden };
  });
}

/** Roles that can score any interview in their company, not only ones they ran */
const FEEDBACK_ANY_INTERVIEW_ROLES = ["ADMIN", "HIRING_MANAGER"];

/** The interviewer can always give feedback; hiring managers and admins can for any interview */
/**
 * An interview can be scored once its time has passed, or earlier if someone
 * marked it as done (or the candidate as a no-show) by hand.
 */
export function interviewHasBeenHeld(interview: { status: string; scheduledAt: Date }): boolean {
  return interview.status === "COMPLETED" || interview.status === "NO_SHOW" || interview.scheduledAt.getTime() <= Date.now();
}

export function canGiveInterviewFeedback(user: { id: string; role: string }, interviewerId: string | null): boolean {
  return interviewerId === user.id || FEEDBACK_ANY_INTERVIEW_ROLES.includes(user.role);
}
