// Emails the hiring team sends to candidates.
// Built from the shared SecureMax email kit so every email looks the same.
// This file also runs in the browser (letter previews), so it imports the
// kit's layout only, never the mail transport.

import {
  emailButton,
  emailDetails,
  emailHeading,
  emailLinkRow,
  emailList,
  emailNotice,
  emailSignature,
  emailSteps,
  emailSubheading,
  emailText,
  escapeHtml,
  renderEmail,
} from "@apex-talent/utils/email/layout";
import type { CalendarLinks } from "./calendar-links";

export interface EmailTemplateData {
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  companyName?: string;
  companyWebsite?: string;
  companyEmail?: string;
  companyPhone?: string;
  companyAddress?: string;
  companyLogoUrl?: string;
  senderName?: string;
  senderTitle?: string;
}

export interface InterviewTemplateData extends EmailTemplateData {
  interviewDate: string;
  interviewTime: string;
  interviewDuration: string;
  interviewType: string;
  interviewerName: string;
  meetingUrl?: string;
  location?: string;
  preInterviewFormUrl?: string;
  /** "Add to calendar" links; built from the real start time, see calendar-links.ts */
  calendarLinks?: CalendarLinks;
}

export interface RescheduleTemplateData extends InterviewTemplateData {
  previousDate: string;
  previousTime: string;
  reason?: string;
}

export interface CancellationTemplateData extends EmailTemplateData {
  interviewDate: string;
  interviewTime: string;
  interviewType: string;
  reason?: string;
}

export interface RejectionTemplateData extends EmailTemplateData {
  rejectionMessage?: string;
  keepInTalentPool?: boolean;
  talentPoolMessage?: string;
}

/**
 * Escape a value before it goes into email HTML. Candidate names, job titles
 * and messages are typed by people, so they must never be read as markup.
 */
export { escapeHtml };

/** Only http(s) links may become buttons in an email. */
function safeUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Return a copy of template data with every string escaped for HTML.
 * Fields ending in "Url" are dropped unless they are http(s) links.
 */
export function escapeTemplateData<T extends object>(data: T): T {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== "string") {
      result[key] = value;
    } else if (key.endsWith("Url")) {
      const url = safeUrl(value);
      result[key] = url === undefined ? undefined : escapeHtml(url);
    } else {
      result[key] = escapeHtml(value);
    }
  }
  return result as T;
}


/** Wraps a candidate email in the standard frame. */
function frame(content: string, data: { companyName?: string; companyLogoUrl?: string }, title: string, preheader?: string): string {
  return renderEmail(content, {
    title,
    preheader,
    audience: "candidate",
    companyName: data.companyName,
    logoUrl: data.companyLogoUrl,
    footerNote: "You're receiving this about your job application.",
  });
}

function signature(data: EmailTemplateData): string {
  return emailSignature(data.senderName || "The Hiring Team", data.senderTitle || "Talent Acquisition");
}

/** "Add to calendar" links under the interview details. */
function calendarLinksHtml(links?: CalendarLinks): string {
  if (!links) return "";
  return `
    <p style="margin: 18px 0 8px 0; font-size: 12.5px; color: #6b6b75;">Add it to your calendar</p>
    ${emailLinkRow([
      { label: "Google Calendar", url: escapeHtml(links.google) },
      { label: "Outlook", url: escapeHtml(links.outlook) },
      { label: "Outlook.com", url: escapeHtml(links.outlookPersonal) },
    ])}`;
}

// Interview Confirmed / Scheduled Template
export function generateInterviewConfirmedEmail(data: InterviewTemplateData): string {
  data = escapeTemplateData(data);
  const content = `
    ${emailHeading("Your interview is confirmed")}
    ${emailText(`Dear ${data.candidateName},`)}
    ${emailText(`Your interview for the <strong style="color: #0b0b0f;">${data.jobTitle}</strong> role is confirmed. We look forward to meeting you.`)}
    ${emailDetails(
      [
        ["Date", data.interviewDate],
        ["Time", data.interviewTime],
        ["Duration", data.interviewDuration],
        ["Format", data.interviewType],
        ["With", data.interviewerName],
        ["Location", data.location],
      ],
      {
        badge: { label: "Confirmed", tone: "success" },
        footer: `${data.meetingUrl ? `<div style="height: 18px;"></div>${emailButton("Join the meeting", data.meetingUrl)}` : ""}${calendarLinksHtml(data.calendarLinks)}`,
      }
    )}
    ${emailSubheading("Getting ready")}
    ${emailList([
      "Read the job description again and think about how your experience fits",
      "Have two or three examples of your work ready to talk through",
      "For video calls, test your camera and microphone and find a quiet spot",
      "Bring your own questions about the role and the team",
    ])}
    ${emailText("A calendar invitation is attached to this email.", { small: true })}
    ${signature(data)}
  `;
  return frame(content, data, "Your interview is confirmed", `${data.interviewDate}, ${data.interviewTime}`);
}

// Interview Rescheduled Template
export function generateInterviewRescheduledEmail(data: RescheduleTemplateData): string {
  data = escapeTemplateData(data);
  const content = `
    ${emailHeading("Your interview has a new time")}
    ${emailText(`Dear ${data.candidateName},`)}
    ${emailText(`Your interview for the <strong style="color: #0b0b0f;">${data.jobTitle}</strong> role has moved. Here are the new details.`)}
    ${data.reason ? emailNotice(`<strong style="color: inherit;">Why it moved:</strong> ${data.reason}`, "warning") : ""}
    ${emailDetails(
      [
        ["New date", data.interviewDate],
        ["New time", data.interviewTime],
        ["Was", `<span style="color: #9a9aa3; text-decoration: line-through;">${data.previousDate}, ${data.previousTime}</span>`],
        ["Duration", data.interviewDuration],
        ["Format", data.interviewType],
        ["With", data.interviewerName],
      ],
      {
        badge: { label: "Rescheduled", tone: "info" },
        footer: `${data.meetingUrl ? `<div style="height: 18px;"></div>${emailButton("Join the meeting", data.meetingUrl)}` : ""}${calendarLinksHtml(data.calendarLinks)}`,
      }
    )}
    ${emailText("Sorry for the change. If the new time doesn't work for you, just reply to this email.")}
    ${signature(data)}
  `;
  return frame(content, data, "Your interview has a new time", `Now ${data.interviewDate}, ${data.interviewTime}`);
}

// Interview Cancelled Template
export function generateInterviewCancelledEmail(data: CancellationTemplateData): string {
  data = escapeTemplateData(data);
  const content = `
    ${emailHeading("Your interview is cancelled")}
    ${emailText(`Dear ${data.candidateName},`)}
    ${emailText(`The interview for the <strong style="color: #0b0b0f;">${data.jobTitle}</strong> role has been cancelled.`)}
    ${emailDetails(
      [
        ["Date", data.interviewDate],
        ["Time", data.interviewTime],
        ["Format", data.interviewType],
      ],
      { badge: { label: "Cancelled", tone: "error" }, struck: true }
    )}
    ${data.reason ? emailNotice(`<strong style="color: inherit;">Reason:</strong> ${data.reason}`, "neutral") : ""}
    ${emailText("If we'd like to find another time, we'll be in touch. You can also reply to this email with any questions.")}
    ${signature(data)}
  `;
  return frame(content, data, "Your interview is cancelled");
}

// Plain letter: a message the recruiter wrote or edited, in the branded frame
export interface PlainLetterData {
  message: string;
  companyName?: string;
  companyLogoUrl?: string;
}

const SIGN_OFF = /^(best regards|kind regards|warm regards|regards|best|thanks|thank you|sincerely|cheers),?$/i;

/** "Best regards,\nName\nTitle" drawn like the other emails' signature: bold name, small muted title. */
function signatureHtml(lines: string[]): string | null {
  if (lines.length < 2 || !SIGN_OFF.test(lines[0].trim())) return null;
  const [signOff, name, ...rest] = lines.map((l) => escapeHtml(l.trim()));
  return emailSignature(name, rest.join("<br>"), signOff);
}

/** Turns plain text into email paragraphs: blank lines split paragraphs, single line breaks stay. */
export function letterParagraphsHtml(message: string): string {
  const paras = message
    .trim()
    .split(/\n\s*\n/)
    .map((para) => para.trim())
    .filter(Boolean);
  return paras
    .map((para, i) => {
      if (i === paras.length - 1) {
        const sig = signatureHtml(para.split("\n"));
        if (sig) return sig;
      }
      return emailText(escapeHtml(para).replace(/\n/g, "<br>"));
    })
    .join("\n");
}

export function generatePlainLetterEmail(data: PlainLetterData): string {
  const companyName = data.companyName ? escapeHtml(data.companyName) : undefined;
  const logo = data.companyLogoUrl ? escapeTemplateData({ companyLogoUrl: data.companyLogoUrl }).companyLogoUrl : undefined;
  return frame(letterParagraphsHtml(data.message), { companyName, companyLogoUrl: logo }, `A message from ${companyName || "SecureMax"}`);
}

/** The starting text of a rejection email. The recruiter can change all of it before sending. */
export function defaultRejectionLetter(params: {
  candidateName: string;
  jobTitle: string;
  companyName?: string;
  senderName?: string;
}): { subject: string; message: string } {
  const company = params.companyName || "SecureMax";
  return {
    subject: `Your application for ${params.jobTitle}`,
    message: [
      `Dear ${params.candidateName},`,
      `Thank you for applying for the ${params.jobTitle} role at ${company}, and for the time you gave to the process.`,
      `After careful thought, we've decided to move forward with other candidates whose experience more closely matches what this role needs right now.`,
      `This wasn't an easy decision. We'd be glad to hear from you again for future roles that fit your skills, so please keep an eye on our careers page.`,
      `We wish you all the best in your search.`,
      `Best regards,\n${params.senderName || "The Hiring Team"}\nTalent Acquisition`,
    ].join("\n\n"),
  };
}

// Application Update / Rejection Template
export function generateApplicationUpdateEmail(data: RejectionTemplateData): string {
  data = escapeTemplateData(data);
  const company = data.companyName || "SecureMax";
  const content = `
    ${emailHeading("An update on your application")}
    ${emailText(`Dear ${data.candidateName},`)}
    ${emailText(`Thank you for your interest in the <strong style="color: #0b0b0f;">${data.jobTitle}</strong> role at ${company}, and for the time you gave to the process.`)}
    ${emailText(data.rejectionMessage || "After careful thought, we've decided to move forward with other candidates whose experience more closely matches what this role needs right now.")}
    ${emailText("This wasn't an easy decision, and we're grateful for the effort you put into your application.")}
    ${
      data.keepInTalentPool !== false
        ? emailNotice(
            `<strong style="color: inherit;">We'd like to stay in touch.</strong> ${data.talentPoolMessage || "We've kept your profile in our talent pool and may reach out when a role that fits your experience opens up."}`,
            "info"
          )
        : ""
    }
    ${emailText("You're welcome to apply for any other role that suits you on our careers page. We wish you all the best in your search.")}
    ${signature(data)}
  `;
  return frame(content, data, "An update on your application");
}

// Initial Acknowledgement Template
export function generateInitialAcknowledgementEmail(data: EmailTemplateData): string {
  data = escapeTemplateData(data);
  const content = `
    ${emailHeading("We received your application")}
    ${emailText(`Dear ${data.candidateName},`)}
    ${emailText(`Thank you for applying for the <strong style="color: #0b0b0f;">${data.jobTitle}</strong> role at ${data.companyName || "SecureMax"}. Your application is now with our hiring team.`)}
    ${emailSubheading("What happens next")}
    ${emailSteps([
      { title: "Review", text: "We read every application, usually within 2 to 5 working days." },
      { title: "First conversation", text: "If your experience fits, a recruiter will reach out to set up a call." },
      { title: "Interviews", text: "Meet the team and find out more about the role." },
    ])}
    ${signature(data)}
  `;
  return frame(content, data, "We received your application", `Thanks for applying for ${data.jobTitle}.`);
}

// General Email Template (for custom messages)
export function generateGeneralEmail(data: EmailTemplateData & { subject: string; messageBody: string }): string {
  data = escapeTemplateData(data);
  const htmlBody = data.messageBody
    .split("\n\n")
    .map((paragraph) => emailText(paragraph.replace(/\n/g, "<br>")))
    .join("");

  const content = `
    ${emailHeading(data.subject)}
    ${emailText(`Dear ${data.candidateName},`)}
    ${htmlBody}
    ${signature(data)}
  `;
  return frame(content, data, data.subject);
}

// Template types for the UI
export const EMAIL_TEMPLATE_TYPES = {
  GENERAL: "No Template (Plain Text)",
  INITIAL_ACKNOWLEDGEMENT: "Application Received",
  INTERVIEW_OPPORTUNITY: "Interview Invitation",
  INTERVIEW_CONFIRMED: "Interview Confirmed",
  INTERVIEW_RESCHEDULED: "Interview Rescheduled",
  APPLICATION_UPDATE: "Application Update",
  REJECTION: "Application Update (Not Selected)",
} as const;
