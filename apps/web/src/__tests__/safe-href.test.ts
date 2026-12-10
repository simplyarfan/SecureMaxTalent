import { describe, expect, it } from "vitest";

import { safeHref } from "@/lib/safe-href";

describe("safeHref", () => {
  it("keeps our own paths and web links", () => {
    expect(safeHref("/api/files/abc?download=true")).toBe("/api/files/abc?download=true");
    expect(safeHref("https://example.com/cv.pdf")).toBe("https://example.com/cv.pdf");
  });

  it("blocks links that could run script or leave the site oddly", () => {
    expect(safeHref("javascript:alert(1)")).toBe("#");
    expect(safeHref("JAVASCRIPT:alert(1)")).toBe("#");
    expect(safeHref("data:text/html,hi")).toBe("#");
    expect(safeHref("//evil.example")).toBe("#");
    expect(safeHref(null)).toBe("#");
  });
});
