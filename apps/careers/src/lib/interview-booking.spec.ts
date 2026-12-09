import { describe, expect, it } from "vitest";

import { openSlots, overlaps } from "./interview-booking";

describe("interview booking", () => {
  const now = new Date("2026-12-10T08:00:00Z");

  it("keeps only slots far enough ahead", () => {
    expect(openSlots(["2026-12-10T08:30:00Z", "2026-12-11T09:00:00Z", 3], now)).toEqual(["2026-12-11T09:00:00Z"]);
    expect(openSlots(null, now)).toEqual([]);
  });

  it("detects overlapping interviews", () => {
    const nine = new Date("2026-12-11T09:00:00Z");
    expect(overlaps(nine, 60, new Date("2026-12-11T09:30:00Z"), 30)).toBe(true);
    expect(overlaps(nine, 60, new Date("2026-12-11T10:00:00Z"), 30)).toBe(false);
  });
});
