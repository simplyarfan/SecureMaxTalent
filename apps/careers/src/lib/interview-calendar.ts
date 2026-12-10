/**
 * "Add to calendar" file for a candidate's interview.
 *
 * The UID matches the one in the HR team's emailed invite, so importing this
 * file updates the same calendar entry instead of creating a second one.
 */

export interface InterviewCalendarParams {
  interviewId: string;
  jobTitle: string;
  companyName: string;
  type: string;
  start: Date;
  durationMinutes: number;
  location?: string | null;
  meetingUrl?: string | null;
  now?: Date;
}

const ICS_DOMAIN = "securemaxtech.com";
const MAX_LINE_OCTETS = 74;
const REMINDER_MINUTES = 15;
const MS_PER_MINUTE = 60 * 1000;

const TYPE_LABELS: Record<string, string> = {
  PHONE_SCREEN: "Phone",
  VIDEO: "Video",
  ONSITE: "On-site",
  TECHNICAL: "Technical",
  CULTURE_FIT: "Culture fit",
  FINAL: "Final",
};

/** 20261208T130000Z */
function formatIcsDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Lines longer than 75 octets must be folded (RFC 5545 section 3.1) */
function foldLine(line: string): string {
  const chunks: string[] = [];
  let rest = line;
  while (rest.length > MAX_LINE_OCTETS) {
    chunks.push(rest.slice(0, MAX_LINE_OCTETS));
    rest = " " + rest.slice(MAX_LINE_OCTETS);
  }
  chunks.push(rest);
  return chunks.join("\r\n");
}

export function interviewCalendarFilename(jobTitle: string): string {
  const slug = jobTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `interview-${slug || "securemax"}.ics`;
}

export function buildInterviewCalendar(params: InterviewCalendarParams): string {
  const now = params.now ?? new Date();
  const end = new Date(params.start.getTime() + params.durationMinutes * MS_PER_MINUTE);
  const typeLabel = TYPE_LABELS[params.type] ?? "Interview";
  const description = [
    `${typeLabel} interview for ${params.jobTitle} at ${params.companyName}.`,
    params.meetingUrl ? `Join: ${params.meetingUrl}` : "",
    "You can see this interview any time in your SecureMax candidate portal.",
  ]
    .filter(Boolean)
    .join("\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SecureMax//Careers//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:interview-${params.interviewId}@${ICS_DOMAIN}`,
    `DTSTAMP:${formatIcsDate(now)}`,
    `DTSTART:${formatIcsDate(params.start)}`,
    `DTEND:${formatIcsDate(end)}`,
    `SUMMARY:${escapeIcsText(`Interview: ${params.jobTitle} at ${params.companyName}`)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    "STATUS:CONFIRMED",
  ];

  const location = params.location || (params.meetingUrl ? "Online" : "");
  if (location) lines.push(`LOCATION:${escapeIcsText(location)}`);
  if (params.meetingUrl) lines.push(`URL:${params.meetingUrl}`);

  lines.push(
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Interview reminder",
    `TRIGGER:-PT${REMINDER_MINUTES}M`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR"
  );
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
