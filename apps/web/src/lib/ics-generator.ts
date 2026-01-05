/**
 * ICS Calendar File Generator
 * Generates .ics files for interview invitations
 */

interface ICSEvent {
  title: string;
  description: string;
  startDate: Date;
  endDate: Date;
  location?: string;
  organizer?: {
    name: string;
    email: string;
  };
  attendees?: Array<{
    name: string;
    email: string;
  }>;
  meetingUrl?: string;
}

/**
 * Formats a date to ICS format (YYYYMMDDTHHMMSSZ)
 */
function formatDateToICS(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/**
 * Escapes special characters in ICS text fields
 */
function escapeICSText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/**
 * Generates a unique identifier for the calendar event
 */
function generateUID(): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 15);
  return `${timestamp}-${random}@securemax.com`;
}

/**
 * Generates an ICS calendar file content
 */
export function generateICSContent(event: ICSEvent): string {
  const uid = generateUID();
  const now = new Date();

  let icsContent = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SecureMax ATS//Interview Scheduler//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${formatDateToICS(now)}`,
    `DTSTART:${formatDateToICS(event.startDate)}`,
    `DTEND:${formatDateToICS(event.endDate)}`,
    `SUMMARY:${escapeICSText(event.title)}`,
    `DESCRIPTION:${escapeICSText(event.description)}`,
  ];

  // Add location if provided
  if (event.location) {
    icsContent.push(`LOCATION:${escapeICSText(event.location)}`);
  }

  // Add meeting URL if provided
  if (event.meetingUrl) {
    icsContent.push(`URL:${event.meetingUrl}`);
  }

  // Add organizer if provided
  if (event.organizer) {
    icsContent.push(
      `ORGANIZER;CN=${escapeICSText(event.organizer.name)}:mailto:${event.organizer.email}`
    );
  }

  // Add attendees if provided
  if (event.attendees && event.attendees.length > 0) {
    event.attendees.forEach((attendee) => {
      icsContent.push(
        `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN=${escapeICSText(attendee.name)}:mailto:${attendee.email}`
      );
    });
  }

  // Add reminder (15 minutes before)
  icsContent.push(
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Reminder",
    "TRIGGER:-PT15M",
    "END:VALARM"
  );

  icsContent.push("END:VEVENT", "END:VCALENDAR");

  return icsContent.join("\r\n");
}

/**
 * Generates ICS content as a base64-encoded data URL for download
 */
export function generateICSDataUrl(event: ICSEvent): string {
  const icsContent = generateICSContent(event);
  const base64Content = Buffer.from(icsContent).toString("base64");
  return `data:text/calendar;base64,${base64Content}`;
}

/**
 * Creates an ICS event for an interview
 */
export function createInterviewICSEvent(params: {
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  scheduledAt: Date;
  durationMinutes: number;
  interviewerName: string;
  interviewerEmail: string;
  meetingUrl?: string;
  location?: string;
  notes?: string;
}): ICSEvent {
  const endDate = new Date(
    params.scheduledAt.getTime() + params.durationMinutes * 60 * 1000
  );

  let description = `Interview for ${params.jobTitle} position.\n\n`;
  description += `Candidate: ${params.candidateName}\n`;

  if (params.meetingUrl) {
    description += `\nJoin Meeting: ${params.meetingUrl}\n`;
  }

  if (params.location) {
    description += `\nLocation: ${params.location}\n`;
  }

  if (params.notes) {
    description += `\nNotes: ${params.notes}\n`;
  }

  return {
    title: `Interview: ${params.candidateName} - ${params.jobTitle}`,
    description,
    startDate: params.scheduledAt,
    endDate,
    location: params.location || (params.meetingUrl ? "Microsoft Teams" : undefined),
    organizer: {
      name: params.interviewerName,
      email: params.interviewerEmail,
    },
    attendees: [
      {
        name: params.candidateName,
        email: params.candidateEmail,
      },
    ],
    meetingUrl: params.meetingUrl,
  };
}
