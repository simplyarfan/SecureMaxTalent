import { describe, it, expect } from "vitest";
import { parseJobDescription } from "./job-format";

describe("parseJobDescription", () => {
  it("turns dash lines into a list under a short heading", () => {
    const text = "You will join a team.\n\nWhat you will do\n- Design systems\n- Work with clients";
    expect(parseJobDescription(text)).toEqual([
      { kind: "paragraph", text: "You will join a team." },
      { kind: "heading", text: "What you will do" },
      { kind: "list", items: ["Design systems", "Work with clients"] },
    ]);
  });

  it("accepts other bullet styles and Windows line endings", () => {
    expect(parseJobDescription("Perks:\r\n• Medical\r\n* Bonus\r\n1. Training")).toEqual([
      { kind: "heading", text: "Perks" },
      { kind: "list", items: ["Medical", "Bonus", "Training"] },
    ]);
  });

  it("keeps plain prose as paragraphs and leaves markup as text", () => {
    expect(parseJobDescription("Line one\nline two\n\n<b>bold</b>")).toEqual([
      { kind: "paragraph", text: "Line one line two" },
      { kind: "paragraph", text: "<b>bold</b>" },
    ]);
  });
});
