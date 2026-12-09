import { describe, it, expect } from "vitest";
import {
  validateScorecardInput,
  parseScorecard,
  owesFeedback,
  visibleScorecards,
  recommendationScore,
  type Scorecard,
} from "@/lib/scorecard";

const card = (by: string): Scorecard => ({
  version: 1,
  recommendation: "YES",
  criteria: [{ name: "Communication", score: 3 }],
  notes: "",
  submittedAt: "2026-12-09T10:00:00.000Z",
  submittedById: by,
});

describe("validateScorecardInput", () => {
  it("accepts a valid scorecard and trims text", () => {
    const r = validateScorecardInput({
      recommendation: "STRONG_YES",
      criteria: [{ name: " Problem solving ", score: 4 }],
      notes: "  Clear thinker ",
    });
    expect(r).toEqual({
      ok: true,
      value: { recommendation: "STRONG_YES", criteria: [{ name: "Problem solving", score: 4 }], notes: "Clear thinker" },
    });
  });

  it("rejects a missing recommendation", () => {
    expect(validateScorecardInput({ criteria: [{ name: "A", score: 2 }] }).ok).toBe(false);
  });

  it("rejects scores outside 1 to 4", () => {
    expect(validateScorecardInput({ recommendation: "NO", criteria: [{ name: "A", score: 5 }] }).ok).toBe(false);
    expect(validateScorecardInput({ recommendation: "NO", criteria: [{ name: "A", score: 2.5 }] }).ok).toBe(false);
  });

  it("rejects an empty criteria list", () => {
    expect(validateScorecardInput({ recommendation: "NO", criteria: [] }).ok).toBe(false);
  });
});

describe("parseScorecard", () => {
  it("ignores old free-form feedback", () => {
    expect(parseScorecard({ text: "good" })).toBeNull();
    expect(parseScorecard(null)).toBeNull();
    expect(parseScorecard(card("u1"))).not.toBeNull();
  });
});

describe("blind feedback", () => {
  const interviews = [
    { id: "i1", interviewerId: "alice", feedback: card("alice") },
    { id: "i2", interviewerId: "bob", feedback: null },
  ];

  it("hides others' scores from someone who still owes feedback", () => {
    expect(owesFeedback(interviews, "bob")).toBe(true);
    const seen = visibleScorecards(interviews, "bob");
    expect(seen[0]).toEqual({ interviewId: "i1", scorecard: null, hidden: true });
  });

  it("shows everything to someone who has submitted or has no interview", () => {
    expect(visibleScorecards(interviews, "alice")[0].hidden).toBe(false);
    expect(visibleScorecards(interviews, "carol")[0].scorecard).not.toBeNull();
  });
});

it("maps recommendations to 1 to 4", () => {
  expect(recommendationScore("STRONG_NO")).toBe(1);
  expect(recommendationScore("STRONG_YES")).toBe(4);
});
