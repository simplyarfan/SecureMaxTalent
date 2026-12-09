import { describe, expect, it } from "vitest";

import { daysBetween, daysOverTarget, stageEnteredAt, stageHealth, DAY_MS, STAGE_TARGET_DAYS } from "@/lib/stage-targets";

describe("stage targets", () => {
  const now = new Date("2026-12-10T12:00:00Z");

  it("counts whole days and never goes negative", () => {
    expect(daysBetween(new Date(now.getTime() - 2.5 * DAY_MS), now)).toBe(2);
    expect(daysBetween(new Date(now.getTime() + DAY_MS), now)).toBe(0);
  });

  it("uses the last stage change, falling back to created date", () => {
    expect(stageEnteredAt("2026-12-01T00:00:00Z", "2026-12-05T00:00:00Z")).toBe("2026-12-05T00:00:00.000Z");
    expect(stageEnteredAt("2026-12-01T00:00:00Z", null)).toBe("2026-12-01T00:00:00.000Z");
  });

  it("grades each stage against its target", () => {
    expect(stageHealth("NEW", 0)).toBe("on-track");
    expect(stageHealth("NEW", STAGE_TARGET_DAYS.NEW)).toBe("due-soon");
    expect(stageHealth("NEW", STAGE_TARGET_DAYS.NEW + 1)).toBe("overdue");
    expect(stageHealth("HIRED", 100)).toBe("none");
  });

  it("reports days over target", () => {
    expect(daysOverTarget("INTERVIEW", STAGE_TARGET_DAYS.INTERVIEW + 3)).toBe(3);
    expect(daysOverTarget("INTERVIEW", 1)).toBe(0);
    expect(daysOverTarget("REJECTED", 50)).toBe(0);
  });
});
