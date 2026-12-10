// Professional HTML Email Templates
// These templates match the SecureMax branding with professional styling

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

/** A row of small "add to calendar" buttons under the interview details. */
function calendarLinksHtml(links?: CalendarLinks): string {
  if (!links) return "";
  const button = (href: string, label: string) =>
    `<a href="${escapeHtml(href)}" style="display: inline-block; margin: 0 8px 8px 0; border: 1px solid #d4d4d8; color: #0b0b0f; text-decoration: none; padding: 8px 14px; border-radius: 6px; font-size: 13px; font-weight: 500;">${label}</a>`;
  return `
          <div style="margin-top: 20px;">
            <p style="margin: 0 0 8px 0; color: #5c5c66; font-size: 13px;">Add it to your calendar</p>
            ${button(links.google, "Google Calendar")}${button(links.outlook, "Outlook")}${button(links.outlookPersonal, "Outlook.com")}
          </div>`;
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
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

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

// SecureMax logo URL - hosted publicly for email compatibility
const SECUREMAX_LOGO_URL =
  process.env.EMAIL_LOGO_URL ||
  (process.env.NEXT_PUBLIC_CAREERS_URL
    ? `${process.env.NEXT_PUBLIC_CAREERS_URL.replace(/\/$/, "")}/brand/securemax-logo.png`
    : "https://securemaxtech.com/wp-content/uploads/2024/04/logo.png");

// Base email wrapper with consistent styling - Clean professional design
const getEmailWrapper = (content: string, companyName: string = "SecureMax", companyEmail?: string, companyPhone?: string, companyWebsite?: string, logoUrl?: string) => {
  const effectiveLogoUrl = logoUrl || SECUREMAX_LOGO_URL;
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Email from ${companyName}</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f4f4f6;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f4f4f6;">
    <tr>
      <td align="center" style="padding: 24px 12px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);">
          <!-- Header -->
          <tr>
            <td style="background: #ffffff; border-top: 4px solid #e31b23; border-bottom: 1px solid #e2e2e6; padding: 24px 32px; border-radius: 16px 16px 0 0;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                <tr>
                  <td style="vertical-align: middle;">
                    <img src="${effectiveLogoUrl}" alt="${companyName}" width="140" height="28" style="height: 28px; width: auto; display: block; border: 0;" />
                  </td>
                  <td style="text-align: right; color: #5c5c66; font-size: 14px; vertical-align: middle;">
                    Talent Acquisition
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Content -->
          <tr>
            <td style="padding: 32px;">
              ${content}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #f4f4f6; padding: 24px 32px; border-radius: 0 0 16px 16px; border-top: 1px solid #e2e2e6;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td>
                    <p style="margin: 0; color: #5c5c66; font-size: 13px; line-height: 2; text-align: center;">
                      Website: <a href="https://securemaxtech.com/" style="color: #c8161d; text-decoration: none;">https://securemaxtech.com/</a><br>
                      LinkedIn: <a href="https://www.linkedin.com/company/securemax" style="color: #c8161d; text-decoration: none;">https://www.linkedin.com/company/securemax</a><br>
                      Phone: +966112299801
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
        <!-- Email footer disclaimer -->
        <p style="margin-top: 24px; color: #9a9aa3; font-size: 12px; text-align: center; line-height: 1.6;">
          This email was sent to you regarding your job application.<br>
          &copy; ${new Date().getFullYear()} ${companyName}. All rights reserved.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
`;
}

// Interview Confirmed / Scheduled Template
export function generateInterviewConfirmedEmail(data: InterviewTemplateData): string {
  data = escapeTemplateData(data);
  const content = `
    <h2 style="margin: 0 0 24px 0; color: #0b0b0f; font-size: 20px; font-weight: 600;">Interview Confirmed</h2>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Your interview for the <strong>${data.jobTitle}</strong> position has been confirmed. We look forward to meeting with you!
    </p>

    <!-- Confirmed Interview Details -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
            <tr>
              <td style="padding-bottom: 16px;">
                <span style="background-color: #22c55e; color: white; padding: 4px 12px; border-radius: 4px; font-size: 12px; font-weight: 600; text-transform: uppercase;">Confirmed</span>
              </td>
            </tr>
          </table>
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width: 100%;">
            <tr>
              <td style="padding: 8px 0; color: #5c5c66; font-size: 14px; width: 100px;">Date</td>
              <td style="padding: 8px 0; color: #0b0b0f; font-size: 14px; font-weight: 600;">${data.interviewDate}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #5c5c66; font-size: 14px;">Time</td>
              <td style="padding: 8px 0; color: #0b0b0f; font-size: 14px; font-weight: 600;">${data.interviewTime}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #5c5c66; font-size: 14px;">Duration</td>
              <td style="padding: 8px 0; color: #0b0b0f; font-size: 14px;">${data.interviewDuration}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #5c5c66; font-size: 14px;">Interviewer</td>
              <td style="padding: 8px 0; color: #0b0b0f; font-size: 14px;">${data.interviewerName}</td>
            </tr>
            ${data.location ? `
            <tr>
              <td style="padding: 8px 0; color: #5c5c66; font-size: 14px;">Location</td>
              <td style="padding: 8px 0; color: #0b0b0f; font-size: 14px;">${data.location}</td>
            </tr>
            ` : ""}
          </table>
          ${data.meetingUrl ? `
          <div style="margin-top: 20px;">
            <a href="${data.meetingUrl}" style="display: inline-block; background-color: #c8161d; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 500; font-size: 14px;">
              Join Meeting
            </a>
          </div>
          ` : ""}
          ${calendarLinksHtml(data.calendarLinks)}
        </td>
      </tr>
    </table>

    <!-- Preparation Tips -->
    <p style="margin: 24px 0 12px 0; color: #0b0b0f; font-size: 15px; font-weight: 600;">Preparation Tips</p>
    <ul style="margin: 0; padding-left: 20px; color: #3a3a42; font-size: 14px; line-height: 1.8;">
      <li>Review the job description and your application</li>
      <li>Prepare examples of your relevant experience</li>
      <li>Test your camera and microphone before the call</li>
      <li>Have a quiet, well-lit space for the interview</li>
      <li>Prepare questions about the role and company</li>
    </ul>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f4f4f6; border: 1px solid #e2e2e6; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 16px;">
          <p style="margin: 0; color: #5c5c66; font-size: 13px; line-height: 1.5;">
            <strong style="color: #0b0b0f;">Calendar Invite:</strong> A calendar invitation (.ics file) is attached to this email. Open it to add this interview to your calendar.
          </p>
        </td>
      </tr>
    </table>

    <p style="margin: 24px 0 0 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #0b0b0f;">${data.senderName || "The Hiring Team"}</strong><br>
      <span style="color: #5c5c66; font-size: 13px;">${data.senderTitle || "Talent Acquisition"}</span>
    </p>
  `;

  return getEmailWrapper(content, data.companyName, data.companyEmail, data.companyPhone, data.companyWebsite, data.companyLogoUrl);
}

// Interview Rescheduled Template
export function generateInterviewRescheduledEmail(data: RescheduleTemplateData): string {
  data = escapeTemplateData(data);
  const content = `
    <h2 style="margin: 0 0 24px 0; color: #0b0b0f; font-size: 20px; font-weight: 600;">Interview Rescheduled</h2>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Your interview for the <strong>${data.jobTitle}</strong> position has been rescheduled. Please find the updated details below.
    </p>

    ${data.reason ? `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #fffbeb; border-left: 3px solid #f59e0b; margin: 16px 0;">
      <tr>
        <td style="padding: 12px 16px;">
          <p style="margin: 0; color: #92400e; font-size: 14px;">
            <strong>Reason:</strong> ${data.reason}
          </p>
        </td>
      </tr>
    </table>
    ` : ""}

    <!-- Schedule Comparison -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 24px 0;">
      <tr>
        <!-- Previous Schedule (Crossed Out) -->
        <td style="width: 48%; vertical-align: top;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 8px;">
            <tr>
              <td style="padding: 20px;">
                <p style="margin: 0 0 12px 0; color: #991b1b; font-size: 14px; font-weight: 600; text-decoration: line-through;">
                  Previous Schedule
                </p>
                <p style="margin: 4px 0; color: #7f1d1d; font-size: 14px; text-decoration: line-through;">
                  Date: ${data.previousDate}
                </p>
                <p style="margin: 4px 0; color: #7f1d1d; font-size: 14px; text-decoration: line-through;">
                  Time: ${data.previousTime}
                </p>
              </td>
            </tr>
          </table>
        </td>
        <td style="width: 4%;"></td>
        <!-- New Schedule -->
        <td style="width: 48%; vertical-align: top;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px;">
            <tr>
              <td style="padding: 20px;">
                <p style="margin: 0 0 12px 0; color: #166534; font-size: 14px; font-weight: 600;">
                  New Schedule
                </p>
                <p style="margin: 4px 0; color: #166534; font-size: 14px;">
                  Date: ${data.interviewDate}
                </p>
                <p style="margin: 4px 0; color: #166534; font-size: 14px;">
                  Time: ${data.interviewTime}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- Full Details -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f4f4f6; border: 1px solid #e2e2e6; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <p style="margin: 0 0 16px 0; color: #0b0b0f; font-size: 15px; font-weight: 600;">Complete Interview Details</p>
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width: 100%;">
            <tr>
              <td style="padding: 8px 0; color: #5c5c66; font-size: 14px; width: 100px;">Date</td>
              <td style="padding: 8px 0; color: #0b0b0f; font-size: 14px;">${data.interviewDate}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #5c5c66; font-size: 14px;">Time</td>
              <td style="padding: 8px 0; color: #0b0b0f; font-size: 14px;">${data.interviewTime}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #5c5c66; font-size: 14px;">Duration</td>
              <td style="padding: 8px 0; color: #0b0b0f; font-size: 14px;">${data.interviewDuration}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #5c5c66; font-size: 14px;">Format</td>
              <td style="padding: 8px 0; color: #0b0b0f; font-size: 14px;">${data.interviewType}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #5c5c66; font-size: 14px;">Interviewer</td>
              <td style="padding: 8px 0; color: #0b0b0f; font-size: 14px;">${data.interviewerName}</td>
            </tr>
          </table>
          ${data.meetingUrl ? `
          <div style="margin-top: 20px;">
            <a href="${data.meetingUrl}" style="display: inline-block; background-color: #c8161d; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 500; font-size: 14px;">
              Join Interview
            </a>
          </div>
          ` : ""}
          ${calendarLinksHtml(data.calendarLinks)}
        </td>
      </tr>
    </table>

    <p style="margin: 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      We apologize for any inconvenience this may cause. Please confirm your availability for the new time by replying to this email.
    </p>

    <p style="margin: 24px 0 0 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #0b0b0f;">${data.senderName || "The Hiring Team"}</strong><br>
      <span style="color: #5c5c66; font-size: 13px;">${data.senderTitle || "Talent Acquisition"}</span>
    </p>
  `;

  return getEmailWrapper(content, data.companyName, data.companyEmail, data.companyPhone, data.companyWebsite, data.companyLogoUrl);
}

// Interview Cancelled Template
export function generateInterviewCancelledEmail(data: CancellationTemplateData): string {
  data = escapeTemplateData(data);
  const content = `
    <h2 style="margin: 0 0 24px 0; color: #0b0b0f; font-size: 20px; font-weight: 600;">Interview Cancelled</h2>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    <p style="margin: 0 0 24px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      The scheduled interview for the <strong>${data.jobTitle}</strong> position has been cancelled.
    </p>

    <!-- Cancelled Interview Details -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; margin: 0 0 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
            <tr>
              <td style="padding-bottom: 16px;">
                <span style="background-color: #ef4444; color: white; padding: 4px 12px; border-radius: 4px; font-size: 12px; font-weight: 600; text-transform: uppercase;">Cancelled</span>
              </td>
            </tr>
          </table>
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width: 100%;">
            <tr>
              <td style="padding: 8px 0; color: #991b1b; font-size: 14px; width: 100px; text-decoration: line-through;">Date</td>
              <td style="padding: 8px 0; color: #991b1b; font-size: 14px; text-decoration: line-through;">${data.interviewDate}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #991b1b; font-size: 14px; text-decoration: line-through;">Time</td>
              <td style="padding: 8px 0; color: #991b1b; font-size: 14px; text-decoration: line-through;">${data.interviewTime}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #991b1b; font-size: 14px; text-decoration: line-through;">Format</td>
              <td style="padding: 8px 0; color: #991b1b; font-size: 14px; text-decoration: line-through;">${data.interviewType}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 0 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #0b0b0f;">${data.senderName || "The Hiring Team"}</strong>
    </p>
  `;

  return getEmailWrapper(content, data.companyName, data.companyEmail, data.companyPhone, data.companyWebsite, data.companyLogoUrl);
}

// Plain letter: a message the recruiter wrote or edited, in the branded frame
export interface PlainLetterData {
  message: string;
  companyName?: string;
  companyLogoUrl?: string;
}

const SIGN_OFF = /^(best regards|kind regards|warm regards|regards|best|thanks|thank you|sincerely|cheers),?$/i;
const PARA_STYLE = "margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;";

/** "Best regards,\nName\nTitle" drawn like the other emails' signature: bold name, small muted title. */
function signatureHtml(lines: string[]): string | null {
  if (lines.length < 2 || !SIGN_OFF.test(lines[0].trim())) return null;
  const [signOff, name, ...rest] = lines.map((l) => escapeHtml(l.trim()));
  const title = rest.length ? `<br><span style="color: #5c5c66; font-size: 13px;">${rest.join("<br>")}</span>` : "";
  return `<p style="margin: 24px 0 0 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">${signOff}<br><strong style="color: #0b0b0f;">${name}</strong>${title}</p>`;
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
        const signature = signatureHtml(para.split("\n"));
        if (signature) return signature;
      }
      return `<p style="${PARA_STYLE}">${escapeHtml(para).replace(/\n/g, "<br>")}</p>`;
    })
    .join("\n");
}

export function generatePlainLetterEmail(data: PlainLetterData): string {
  const companyName = data.companyName ? escapeHtml(data.companyName) : undefined;
  const logo = data.companyLogoUrl ? escapeTemplateData({ companyLogoUrl: data.companyLogoUrl }).companyLogoUrl : undefined;
  return getEmailWrapper(letterParagraphsHtml(data.message), companyName, undefined, undefined, undefined, logo);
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
  const content = `
    <h2 style="margin: 0 0 24px 0; color: #0b0b0f; font-size: 20px; font-weight: 600;">Application Update</h2>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Thank you for your interest in the <strong>${data.jobTitle}</strong> position at ${data.companyName || "SecureMax"} and for taking the time to apply.
    </p>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      ${data.rejectionMessage || "After careful consideration, we have decided to move forward with other candidates whose experience more closely matches our current requirements."}
    </p>

    <p style="margin: 0 0 24px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      We appreciate the effort you put into your application and want you to know that this was a difficult decision given the quality of candidates we received.
    </p>

    ${data.keepInTalentPool !== false ? `
    <!-- Talent Pool Section -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <p style="margin: 0 0 12px 0; color: #1e40af; font-size: 15px; font-weight: 600;">
            Your Profile is in Our Talent Pool
          </p>
          <p style="margin: 0; color: #1e3a8a; font-size: 14px; line-height: 1.6;">
            ${data.talentPoolMessage || "We were impressed with your background and have added your profile to our talent pool. When future opportunities arise that match your skills and experience, we may reach out to you directly."}
          </p>
        </td>
      </tr>
    </table>
    ` : ""}

    <!-- Next Steps -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f4f4f6; border: 1px solid #e2e2e6; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <p style="margin: 0 0 16px 0; color: #0b0b0f; font-size: 15px; font-weight: 600;">What's Next?</p>
          <ul style="margin: 0; padding-left: 20px; color: #3a3a42; font-size: 14px; line-height: 1.8;">
            <li>Keep an eye on our careers page for new opportunities</li>
            <li>Follow us on LinkedIn for company updates</li>
            <li>Feel free to apply for other positions that match your skills</li>
          </ul>
        </td>
      </tr>
    </table>

    <p style="margin: 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      We wish you the best of luck in your career journey and hope our paths may cross again in the future.
    </p>

    <p style="margin: 24px 0 0 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #0b0b0f;">${data.senderName || "The Hiring Team"}</strong><br>
      <span style="color: #5c5c66; font-size: 13px;">${data.senderTitle || "Talent Acquisition"}</span>
    </p>
  `;

  return getEmailWrapper(content, data.companyName, data.companyEmail, data.companyPhone, data.companyWebsite, data.companyLogoUrl);
}

// Initial Acknowledgement Template
export function generateInitialAcknowledgementEmail(data: EmailTemplateData): string {
  data = escapeTemplateData(data);
  const content = `
    <h2 style="margin: 0 0 24px 0; color: #0b0b0f; font-size: 20px; font-weight: 600;">Application Received</h2>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Thank you for applying for the <strong>${data.jobTitle}</strong> position at ${data.companyName || "SecureMax"}. We appreciate your interest in joining our team!
    </p>

    <!-- Success Message -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 20px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
            <tr>
              <td style="padding-bottom: 8px;">
                <span style="background-color: #22c55e; color: white; padding: 4px 12px; border-radius: 4px; font-size: 12px; font-weight: 600; text-transform: uppercase;">Received</span>
              </td>
            </tr>
          </table>
          <p style="margin: 8px 0 0 0; color: #166534; font-size: 14px; line-height: 1.5;">
            Your application has been successfully submitted and is now under review.
          </p>
        </td>
      </tr>
    </table>

    <!-- What Happens Next -->
    <p style="margin: 24px 0 16px 0; color: #0b0b0f; font-size: 15px; font-weight: 600;">What Happens Next?</p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f4f4f6; border: 1px solid #e2e2e6; border-radius: 8px;">
      <tr>
        <td style="padding: 24px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width: 100%;">
            <tr>
              <td style="padding: 8px 0; vertical-align: top; width: 40px;">
                <span style="background-color: #c8161d; color: white; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">1</span>
              </td>
              <td style="padding: 8px 0; color: #3a3a42; font-size: 14px;">
                <strong style="color: #0b0b0f;">Application Review</strong><br>
                <span style="color: #5c5c66;">Our team will carefully review your application (2-5 business days)</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #e2e2e6; color: #5c5c66; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">2</span>
              </td>
              <td style="padding: 8px 0; color: #3a3a42; font-size: 14px;">
                <strong style="color: #0b0b0f;">Initial Screening</strong><br>
                <span style="color: #5c5c66;">If selected, we'll reach out for an initial conversation</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #e2e2e6; color: #5c5c66; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">3</span>
              </td>
              <td style="padding: 8px 0; color: #3a3a42; font-size: 14px;">
                <strong style="color: #0b0b0f;">Interview Process</strong><br>
                <span style="color: #5c5c66;">Meet with our team to discuss your experience and the role</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <p style="margin: 24px 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      In the meantime, feel free to explore our website to learn more about our company culture and values.
    </p>

    <p style="margin: 24px 0 0 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #0b0b0f;">${data.senderName || "The Hiring Team"}</strong><br>
      <span style="color: #5c5c66; font-size: 13px;">${data.senderTitle || "Talent Acquisition"}</span>
    </p>
  `;

  return getEmailWrapper(content, data.companyName, data.companyEmail, data.companyPhone, data.companyWebsite, data.companyLogoUrl);
}

// General Email Template (for custom messages)
export function generateGeneralEmail(data: EmailTemplateData & { subject: string; messageBody: string }): string {
  data = escapeTemplateData(data);
  // Convert plain text to HTML paragraphs
  const htmlBody = data.messageBody
    .split('\n\n')
    .map(paragraph => `<p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">${paragraph.replace(/\n/g, '<br>')}</p>`)
    .join('');

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #0b0b0f; font-size: 20px; font-weight: 600;">${data.subject}</h2>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    ${htmlBody}

    <p style="margin: 24px 0 0 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #0b0b0f;">${data.senderName || "The Hiring Team"}</strong><br>
      <span style="color: #5c5c66; font-size: 13px;">${data.senderTitle || "Talent Acquisition"}</span>
    </p>
  `;

  return getEmailWrapper(content, data.companyName, data.companyEmail, data.companyPhone, data.companyWebsite, data.companyLogoUrl);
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
