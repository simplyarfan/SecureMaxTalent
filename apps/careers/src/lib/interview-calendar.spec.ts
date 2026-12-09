import { describe, expect, it } from "vitest";

import { buildInterviewCalendar, escapeIcsText, interviewCalendarFilename } from "./interview-calendar";

describe("interview calendar file", () => {
  const base = {
    interviewId: "iv-1",
    jobTitle: "Cyber Security Analyst",
    companyName: "SecureMax",
    type: "VIDEO",
    start: new Date("2026-12-14T09:00:00Z"),
    durationMinutes: 45,
    meetingUrl: "https://teams.example/meet/1",
    now: new Date("2026-12-10T08:00:00Z"),
  };

  it("uses the same UID as the emailed invite and the right times", () => {
    const ics = buildInterviewCalendar(base);
    expect(ics).toContain("UID:interview-iv-1@securemaxtech.com");
    expect(ics).toContain("DTSTART:20261214T090000Z");
    expect(ics).toContain("DTEND:20261214T094500Z");
    expect(ics).toContain("METHOD:PUBLISH");
    expect(ics).toContain("LOCATION:Online");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("prefers a real location and folds long lines", () => {
    const ics = buildInterviewCalendar({ ...base, meetingUrl: null, location: "Riyadh office, floor 3" });
    expect(ics).toContain("LOCATION:Riyadh office\\, floor 3");
    expect(ics).not.toContain("URL:");
    for (const line of ics.split("\r\n")) expect(line.length).toBeLessThanOrEqual(75);
  });

  it("escapes special characters", () => {
    expect(escapeIcsText("a;b,c\\d\ne")).toBe("a\;b\\,c\\\\d\\ne");
  });

  it("makes a safe file name", () => {
    expect(interviewCalendarFilename("Senior DevOps / SRE")).toBe("interview-senior-devops-sre.ics");
    expect(interviewCalendarFilename("!!!")).toBe("interview-securemax.ics");
  });
});
