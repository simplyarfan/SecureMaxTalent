import { describe, it, expect, vi } from "vitest";

// interview-service pulls in the Graph client, which needs the database; neither is used here
vi.mock("@/lib/db", () => ({ default: {} }));
vi.mock("../lib/db", () => ({ default: {} }));
vi.mock("../lib/redis", () => ({ cacheGet: vi.fn(), cacheSet: vi.fn() }));

import {
  buildInterviewIcsAttachment,
  formatDuration,
  formatInterviewSlot,
  getApplicantContact,
  toInterviewMode,
} from "../lib/interview-service";
import { generateInterviewIcs } from "../lib/ics-generator";

const details = {
  interviewId: "abc-123",
  applicantName: "Sara Ali",
  applicantEmail: "sara@example.com",
  jobTitle: "Data Engineer, Platform",
  companyName: "SecureMax",
  type: "VIDEO" as const,
  start: new Date("2026-12-10T07:00:00Z"),
  durationMinutes: 45,
  meetingUrl: "https://teams.microsoft.com/l/meetup-join/xyz",
  location: null,
  organizer: { name: "Recruiter", email: "recruiter@example.com" },
};

describe("formatInterviewSlot", () => {
  it("shows the time in Riyadh time, not the server's UTC", () => {
    const slot = formatInterviewSlot(new Date("2026-12-10T07:00:00Z"));
    expect(slot.date).toBe("Thursday, December 10, 2026");
    expect(slot.time).toBe("10:00 AM GMT+3");
  });

  it("rolls over to the next day in Riyadh when UTC is still the day before", () => {
    const slot = formatInterviewSlot(new Date("2026-12-10T22:30:00Z"));
    expect(slot.date).toBe("Friday, December 11, 2026");
    expect(slot.time).toBe("1:30 AM GMT+3");
  });
});

describe("helpers", () => {
  it("formats durations", () => {
    expect(formatDuration(30)).toBe("30 minutes");
    expect(formatDuration(60)).toBe("1 hour");
    expect(formatDuration(90)).toBe("1.5 hours");
    expect(formatDuration(120)).toBe("2 hours");
  });

  it("maps interview types to email modes", () => {
    expect(toInterviewMode("VIDEO")).toBe("video");
    expect(toInterviewMode("PHONE_SCREEN")).toBe("phone");
    expect(toInterviewMode("ONSITE")).toBe("in-person");
  });

  it("reads the applicant from either a candidate or a guest", () => {
    expect(
      getApplicantContact({ candidate: null, guestApplicant: { fullName: "G", email: "g@x.com" } })
    ).toEqual({ name: "G", email: "g@x.com" });
    expect(
      getApplicantContact({ candidate: { fullName: "C", email: "c@x.com" }, guestApplicant: null })
    ).toEqual({ name: "C", email: "c@x.com" });
  });
});

describe("interview .ics", () => {
  it("uses one UID per interview so updates replace the same calendar entry", () => {
    const first = generateInterviewIcs({ ...details, method: "REQUEST", title: "t", description: "d", end: details.start, location: undefined, attendee: { name: "a", email: "a@x.com" } });
    expect(first).toContain("UID:interview-abc-123@securemaxtech.com");
    expect(first).toContain("METHOD:REQUEST");
    expect(first).toContain("DTSTART:20261210T070000Z");
    expect(first).toContain("STATUS:CONFIRMED");
  });

  it("escapes commas and folds long lines", () => {
    const ics = Buffer.from(buildInterviewIcsAttachment(details).contentBytes, "base64").toString("utf8");
    expect(ics).toContain("SUMMARY:Interview: Data Engineer\\, Platform at SecureMax");
    expect(ics).toContain("DTEND:20261210T074500Z");
    for (const line of ics.split("\r\n")) {
      expect(line.length).toBeLessThanOrEqual(75);
    }
  });

  it("builds a cancellation that removes the entry", () => {
    const attachment = buildInterviewIcsAttachment(details, "CANCEL");
    const ics = Buffer.from(attachment.contentBytes, "base64").toString("utf8");
    expect(attachment.name).toBe("interview-cancelled.ics");
    expect(ics).toContain("METHOD:CANCEL");
    expect(ics).toContain("STATUS:CANCELLED");
    expect(ics).not.toContain("BEGIN:VALARM");
  });
});
