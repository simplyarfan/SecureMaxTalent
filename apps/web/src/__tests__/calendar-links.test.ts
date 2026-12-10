import { describe, expect, it } from "vitest";
import { buildCalendarLinks } from "@/lib/calendar-links";
import { generateInterviewConfirmedEmail } from "@/lib/email-templates";

const event = { title: "Interview: Data Analyst", start: new Date("2026-12-13T07:00:00Z"), durationMinutes: 45, details: "Join: https://teams.example/x" };

describe("buildCalendarLinks", () => {
  it("fills in Google Calendar's start and end", () => {
    const url = new URL(buildCalendarLinks(event).google);
    expect(url.searchParams.get("dates")).toBe("20261213T070000Z/20261213T074500Z");
    expect(url.searchParams.get("text")).toBe("Interview: Data Analyst");
  });

  it("fills in Outlook's start and end", () => {
    const url = new URL(buildCalendarLinks(event).outlook);
    expect(url.searchParams.get("startdt")).toBe("2026-12-13T07:00:00.000Z");
    expect(url.searchParams.get("enddt")).toBe("2026-12-13T07:45:00.000Z");
  });
});

describe("interview email", () => {
  it("shows the add-to-calendar buttons", () => {
    const html = generateInterviewConfirmedEmail({
      candidateName: "Lina",
      candidateEmail: "",
      jobTitle: "Data Analyst",
      interviewDate: "Sun 13 Dec",
      interviewTime: "10:00 AM",
      interviewDuration: "45 minutes",
      interviewType: "Video",
      interviewerName: "Noura",
      calendarLinks: buildCalendarLinks(event),
    });
    expect(html).toContain("Google Calendar");
    expect(html).toContain("outlook.office.com");
    expect(html).toContain("&amp;");
  });
});
