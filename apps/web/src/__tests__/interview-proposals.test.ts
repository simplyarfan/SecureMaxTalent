import { describe, expect, it } from "vitest";

import { MIN_LEAD_MINUTES, openSlots, validateProposalInput } from "@/lib/interview-proposals";

const now = new Date("2026-12-10T08:00:00Z");
const at = (h: number) => new Date(Date.UTC(2026, 11, 11, h)).toISOString();
const base = { type: "VIDEO", durationMinutes: 60, slots: [at(9), at(11)] };

describe("interview proposals", () => {
  it("accepts a valid proposal and sorts the times", () => {
    const r = validateProposalInput({ ...base, slots: [at(11), at(9)], meetingUrl: "https://teams.example/x" }, now);
    expect(r.ok && r.value.slots).toEqual([at(9), at(11)]);
    expect(r.ok && r.value.meetingUrl).toBe("https://teams.example/x");
  });

  it("needs at least two distinct times", () => {
    expect(validateProposalInput({ ...base, slots: [at(9), at(9)] }, now).ok).toBe(false);
  });

  it("rejects overlapping, past and too-soon times", () => {
    const halfHour = new Date(Date.UTC(2026, 11, 11, 9, 30)).toISOString();
    expect(validateProposalInput({ ...base, slots: [at(9), halfHour] }, now).ok).toBe(false);
    const soon = new Date(now.getTime() + (MIN_LEAD_MINUTES - 5) * 60000).toISOString();
    expect(validateProposalInput({ ...base, slots: [soon, at(11)] }, now).ok).toBe(false);
  });

  it("requires a place for in-person and https links", () => {
    expect(validateProposalInput({ ...base, type: "ONSITE" }, now).ok).toBe(false);
    expect(validateProposalInput({ ...base, type: "ONSITE", location: "Riyadh office" }, now).ok).toBe(true);
    expect(validateProposalInput({ ...base, meetingUrl: "http://x" }, now).ok).toBe(false);
  });

  it("rejects odd lengths and types", () => {
    expect(validateProposalInput({ ...base, durationMinutes: 50 }, now).ok).toBe(false);
    expect(validateProposalInput({ ...base, type: "LUNCH" }, now).ok).toBe(false);
  });

  it("drops slots that are too soon to book", () => {
    expect(openSlots([at(9), "2026-12-10T08:30:00.000Z", 5], now)).toEqual([at(9)]);
    expect(openSlots("nope", now)).toEqual([]);
  });
});

describe("proposal lengths", () => {
  it("allows 15 minutes and refuses 90", () => {
    expect(validateProposalInput({ ...base, durationMinutes: 15 }, now).ok).toBe(true);
    expect(validateProposalInput({ ...base, durationMinutes: 90 }, now).ok).toBe(false);
  });
});
