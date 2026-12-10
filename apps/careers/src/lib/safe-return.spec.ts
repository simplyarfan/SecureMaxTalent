import { describe, expect, it } from "vitest";

import { safeReturnPath } from "./safe-return";

describe("safeReturnPath", () => {
  it("keeps paths on this site", () => {
    expect(safeReturnPath("/jobs/123")).toBe("/jobs/123");
    expect(safeReturnPath("/portal?tab=applications")).toBe("/portal?tab=applications");
  });

  it("refuses other sites, however they are written", () => {
    expect(safeReturnPath("https://evil.example")).toBe("/portal");
    expect(safeReturnPath("//evil.example")).toBe("/portal");
    expect(safeReturnPath("/\\evil.example")).toBe("/portal");
    expect(safeReturnPath("javascript:alert(1)")).toBe("/portal");
  });

  it("uses the fallback when nothing is given", () => {
    expect(safeReturnPath(null)).toBe("/portal");
    expect(safeReturnPath("", "")).toBe("");
  });
});
