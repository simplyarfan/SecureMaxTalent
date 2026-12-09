/**
 * Shared helpers for scheduling, rescheduling and cancelling interviews:
 * company-time formatting, applicant contact details, the candidate's .ics file
 * and the interviewer's Outlook calendar event.
 */

import type { InterviewType } from "@prisma/client";
import { generateInterviewIcs } from "./ics-generator";
import {
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
} from "./microsoft-graph";
import type { EmailAttachment, InterviewMode } from "./email-service";

/**
 * Interview times in emails are shown in the company's time zone, not the
 * server's (Vercel runs in UTC). Override with COMPANY_TIMEZONE if needed.
 */
export const COMPANY_TIMEZONE = process.env.COMPANY_TIMEZONE || "Asia/Riyadh";

export function formatInterviewSlot(date: Date): { date: string; time: string } {
  const day = new Intl.DateTimeFormat("en-US", {
    timeZone: COMPANY_TIMEZONE,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);

  // e.g. "4:00 PM GMT+3"
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: COMPANY_TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "shortOffset",
  }).format(date);

  return { date: day, time };
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`;
  const hours = minutes / 60;
  return Number.isInteger(hours) ? `${hours} hour${hours > 1 ? "s" : ""}` : `${hours} hours`;
}

export function toInterviewMode(type: InterviewType): InterviewMode {
  if (type === "VIDEO") return "video";
  if (type === "PHONE_SCREEN") return "phone";
  return "in-person";
}

interface Person {
  fullName: string;
  email: string;
}

/** Applications belong to either a registered candidate or a guest applicant */
export function getApplicantContact(application: {
  candidate: Person | null;
  guestApplicant: Person | null;
}): { name: string; email: string } {
  const person = application.candidate || application.guestApplicant;
  return {
    name: person?.fullName || "Candidate",
    email: person?.email || "",
  };
}

export interface InterviewCalendarDetails {
  interviewId: string;
  applicantName: string;
  applicantEmail: string;
  jobTitle: string;
  companyName: string;
  type: InterviewType;
  start: Date;
  durationMinutes: number;
  meetingUrl?: string | null;
  location?: string | null;
  organizer: { name: string; email: string };
}

function endOf(details: InterviewCalendarDetails): Date {
  return new Date(details.start.getTime() + details.durationMinutes * 60 * 1000);
}

/** The .ics file attached to the candidate's email, so the interview lands in their calendar */
export function buildInterviewIcsAttachment(
  details: InterviewCalendarDetails,
  method: "REQUEST" | "CANCEL" = "REQUEST"
): EmailAttachment {
  const mode = toInterviewMode(details.type);
  const lines = [`Interview for the ${details.jobTitle} position at ${details.companyName}.`];
  if (details.meetingUrl) lines.push("", `Join the meeting: ${details.meetingUrl}`);
  if (details.location) lines.push("", `Location: ${details.location}`);
  if (mode === "phone") lines.push("", "We will call you on the phone number in your application.");

  const ics = generateInterviewIcs({
    interviewId: details.interviewId,
    method,
    title: `Interview: ${details.jobTitle} at ${details.companyName}`,
    description: lines.join("\n"),
    start: details.start,
    end: endOf(details),
    location: details.location || undefined,
    meetingUrl: details.meetingUrl || undefined,
    organizer: details.organizer,
    attendee: { name: details.applicantName, email: details.applicantEmail },
  });

  return {
    name: method === "CANCEL" ? "interview-cancelled.ics" : "interview.ics",
    contentType: "text/calendar",
    contentBytes: Buffer.from(ics, "utf8").toString("base64"),
  };
}

function calendarEventFields(details: InterviewCalendarDetails) {
  const lines = [
    `Candidate: ${details.applicantName}${details.applicantEmail ? ` (${details.applicantEmail})` : ""}`,
    `Position: ${details.jobTitle}`,
  ];
  return {
    subject: `Interview: ${details.applicantName} - ${details.jobTitle}`,
    start: details.start,
    end: endOf(details),
    body: lines.join("\n"),
    location: details.location || (details.meetingUrl ? "Microsoft Teams" : ""),
    joinUrl: details.meetingUrl || undefined,
  };
}

/**
 * Put the interview on the interviewer's Outlook calendar.
 * Best effort: a calendar failure never blocks scheduling, it is only logged.
 */
export async function addInterviewToCalendar(
  userId: string,
  details: InterviewCalendarDetails
): Promise<string | null> {
  const result = await createCalendarEvent(userId, calendarEventFields(details));
  if (!result.success) {
    console.warn("Could not add interview to Outlook calendar:", result.error);
    return null;
  }
  return result.eventId || null;
}

export async function updateInterviewInCalendar(
  userId: string,
  eventId: string,
  details: InterviewCalendarDetails
): Promise<void> {
  const result = await updateCalendarEvent(userId, eventId, calendarEventFields(details));
  if (!result.success) {
    console.warn("Could not update interview in Outlook calendar:", result.error);
  }
}

export async function removeInterviewFromCalendar(userId: string, eventId: string): Promise<void> {
  const result = await deleteCalendarEvent(userId, eventId);
  if (!result.success) {
    console.warn("Could not remove interview from Outlook calendar:", result.error);
  }
}
