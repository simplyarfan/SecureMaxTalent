import { describe, expect, it } from "vitest";
import { isSelfApplied, screeningEmailNote } from "@/lib/application-source";
import { formatClock } from "@/components/ui/SlotPicker";

describe("isSelfApplied", () => {
  it("counts careers-site and guest applications as applied", () => {
    expect(isSelfApplied("DIRECT")).toBe(true);
    expect(isSelfApplied("GUEST")).toBe(true);
  });

  it("treats anything the team added as added", () => {
    expect(isSelfApplied("RECRUITER")).toBe(false);
    expect(isSelfApplied("REFERRAL")).toBe(false);
    expect(isSelfApplied(null)).toBe(false);
  });
});

describe("screeningEmailNote", () => {
  it("says the email went out", () => {
    expect(screeningEmailNote("sent", "Lina")).toContain("Lina got an email");
  });

  it("says nothing for people the team added", () => {
    expect(screeningEmailNote("added-by-team", "Lina")).toBe("");
    expect(screeningEmailNote(undefined, "Lina")).toBe("");
  });
});

describe("formatClock", () => {
  it("shows 12-hour times", () => {
    expect(formatClock("08:00")).toBe("8:00 AM");
    expect(formatClock("12:30")).toBe("12:30 PM");
    expect(formatClock("19:30")).toBe("7:30 PM");
  });
});
