/**
 * ICS calendar files for interview emails.
 *
 * The UID is fixed per interview, so a reschedule (higher SEQUENCE) updates the
 * same entry in the candidate's calendar and a cancellation (METHOD:CANCEL)
 * removes it.
 */

export interface InterviewIcsParams {
  interviewId: string;
  method: "REQUEST" | "CANCEL";
  title: string;
  description: string;
  start: Date;
  end: Date;
  location?: string;
  meetingUrl?: string;
  organizer: { name: string; email: string };
  attendee: { name: string; email: string };
}

const ICS_DOMAIN = "securemaxtech.com";

/** 20261208T130000Z */
function formatIcsDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Lines longer than 75 octets must be folded (RFC 5545 section 3.1) */
function foldLine(line: string): string {
  const chunks: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    chunks.push(rest.slice(0, 74));
    rest = " " + rest.slice(74);
  }
  chunks.push(rest);
  return chunks.join("\r\n");
}

export function generateInterviewIcs(params: InterviewIcsParams): string {
  const now = new Date();
  const isCancel = params.method === "CANCEL";
  // Seconds since epoch only ever grows, so each update supersedes the last one
  const sequence = Math.floor(now.getTime() / 1000);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SecureMax//Talent//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${params.method}`,
    "BEGIN:VEVENT",
    `UID:interview-${params.interviewId}@${ICS_DOMAIN}`,
    `SEQUENCE:${sequence}`,
    `DTSTAMP:${formatIcsDate(now)}`,
    `DTSTART:${formatIcsDate(params.start)}`,
    `DTEND:${formatIcsDate(params.end)}`,
    `SUMMARY:${escapeIcsText(params.title)}`,
    `DESCRIPTION:${escapeIcsText(params.description)}`,
    `STATUS:${isCancel ? "CANCELLED" : "CONFIRMED"}`,
    `ORGANIZER;CN=${escapeIcsText(params.organizer.name)}:mailto:${params.organizer.email}`,
    `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=FALSE;CN=${escapeIcsText(params.attendee.name)}:mailto:${params.attendee.email}`,
  ];

  const location = params.location || (params.meetingUrl ? "Microsoft Teams" : undefined);
  if (location) lines.push(`LOCATION:${escapeIcsText(location)}`);
  if (params.meetingUrl) lines.push(`URL:${params.meetingUrl}`);

  if (!isCancel) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:Interview reminder",
      "TRIGGER:-PT15M",
      "END:VALARM"
    );
  }

  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
