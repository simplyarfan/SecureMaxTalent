// Professional HTML Email Templates
// These templates match the SecureMax branding with professional styling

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

// SecureMax logo URL - hosted publicly for email compatibility
const SECUREMAX_LOGO_URL = "https://www.securemaxtech.com/assets/images/logo.png";

// Base email wrapper with consistent styling - Clean professional design
const getEmailWrapper = (content: string, companyName: string = "SecureMax", companyEmail?: string, companyPhone?: string, companyWebsite?: string, logoUrl?: string) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Email from ${companyName}</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f3f4f6;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f3f4f6;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="background-color: #ffffff; border-radius: 8px; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);">
          <!-- Header -->
          <tr>
            <td style="background: #f9fafb; border-bottom: 1px solid #e5e7eb; padding: 24px 32px; border-radius: 8px 8px 0 0;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                <tr>
                  <td style="vertical-align: middle;">
                    ${logoUrl ? `<img src="${logoUrl}" alt="${companyName}" style="height: 36px; width: auto; display: block;" />` : `<span style="font-size: 20px; font-weight: 600; color: #111827;">${companyName}</span>`}
                  </td>
                  <td style="text-align: right; color: #6b7280; font-size: 14px; vertical-align: middle;">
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
            <td style="background-color: #f9fafb; padding: 24px 32px; border-radius: 0 0 8px 8px; border-top: 1px solid #e5e7eb;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td>
                    <p style="margin: 0; color: #6b7280; font-size: 13px; line-height: 2; text-align: center;">
                      Website: <a href="https://securemaxtech.com/" style="color: #2563eb; text-decoration: none;">https://securemaxtech.com/</a><br>
                      LinkedIn: <a href="https://www.linkedin.com/company/securemax" style="color: #2563eb; text-decoration: none;">https://www.linkedin.com/company/securemax</a><br>
                      Phone: +966112299801
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
        <!-- Email footer disclaimer -->
        <p style="margin-top: 24px; color: #9ca3af; font-size: 12px; text-align: center; line-height: 1.6;">
          This email was sent to you regarding your job application.<br>
          &copy; ${new Date().getFullYear()} ${companyName}. All rights reserved.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
`;

// Interview Opportunity / Interview Invitation Template
export function generateInterviewOpportunityEmail(data: InterviewTemplateData): string {
  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Interview Invitation</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      We are pleased to invite you for an interview for the <strong>${data.jobTitle}</strong> position at ${data.companyName || "SecureMax"}.
      Your application has been reviewed and we believe your qualifications make you a strong candidate for this role.
    </p>

    <!-- Interview Details Box -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <p style="margin: 0 0 16px 0; color: #111827; font-size: 15px; font-weight: 600;">Interview Details</p>
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width: 100%;">
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 100px;">Date</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.interviewDate}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Time</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.interviewTime}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Duration</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.interviewDuration}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Format</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.interviewType}</td>
            </tr>
            ${data.location ? `
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Location</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.location}</td>
            </tr>
            ` : ""}
          </table>
          ${data.meetingUrl ? `
          <div style="margin-top: 20px;">
            <a href="${data.meetingUrl}" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 500; font-size: 14px;">
              Join Interview
            </a>
          </div>
          ` : ""}
        </td>
      </tr>
    </table>

    ${data.preInterviewFormUrl ? `
    <!-- Action Required Box -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #fffbeb; border: 1px solid #fcd34d; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 20px;">
          <p style="margin: 0 0 12px 0; color: #92400e; font-size: 14px; font-weight: 600;">Action Required</p>
          <p style="margin: 0 0 16px 0; color: #78350f; font-size: 14px; line-height: 1.5;">
            Please complete our pre-interview form before your scheduled interview.
          </p>
          <a href="${data.preInterviewFormUrl}" style="display: inline-block; background-color: #d97706; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: 500; font-size: 14px;">
            Complete Form
          </a>
        </td>
      </tr>
    </table>
    ` : ""}

    <!-- What to Expect Section -->
    <p style="margin: 24px 0 12px 0; color: #111827; font-size: 15px; font-weight: 600;">What to Expect</p>
    <ul style="margin: 0; padding-left: 20px; color: #374151; font-size: 14px; line-height: 1.8;">
      <li>Discussion about your experience and qualifications</li>
      <li>Overview of the role and team structure</li>
      <li>Opportunity to ask questions about the position</li>
      <li>Next steps in the hiring process</li>
    </ul>

    <p style="margin: 24px 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Please confirm your attendance by replying to this email. If you need to reschedule, let us know as soon as possible.
    </p>

    <p style="margin: 24px 0 0 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #111827;">${data.senderName || "The Hiring Team"}</strong>
    </p>
  `;

  return getEmailWrapper(content, data.companyName, data.companyEmail, data.companyPhone, data.companyWebsite, data.companyLogoUrl);
}

// Interview Confirmed / Scheduled Template
export function generateInterviewConfirmedEmail(data: InterviewTemplateData): string {
  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Interview Confirmed</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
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
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 100px;">Date</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 600;">${data.interviewDate}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Time</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px; font-weight: 600;">${data.interviewTime}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Duration</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.interviewDuration}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Interviewer</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.interviewerName}</td>
            </tr>
            ${data.location ? `
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Location</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.location}</td>
            </tr>
            ` : ""}
          </table>
          ${data.meetingUrl ? `
          <div style="margin-top: 20px;">
            <a href="${data.meetingUrl}" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 500; font-size: 14px;">
              Join Meeting
            </a>
          </div>
          ` : ""}
        </td>
      </tr>
    </table>

    <!-- Preparation Tips -->
    <p style="margin: 24px 0 12px 0; color: #111827; font-size: 15px; font-weight: 600;">Preparation Tips</p>
    <ul style="margin: 0; padding-left: 20px; color: #374151; font-size: 14px; line-height: 1.8;">
      <li>Review the job description and your application</li>
      <li>Prepare examples of your relevant experience</li>
      <li>Test your camera and microphone before the call</li>
      <li>Have a quiet, well-lit space for the interview</li>
      <li>Prepare questions about the role and company</li>
    </ul>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 16px;">
          <p style="margin: 0; color: #6b7280; font-size: 13px; line-height: 1.5;">
            <strong style="color: #111827;">Calendar Invite:</strong> A calendar invitation (.ics file) is attached to this email. Open it to add this interview to your calendar.
          </p>
        </td>
      </tr>
    </table>

    <p style="margin: 24px 0 0 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #111827;">${data.senderName || "The Hiring Team"}</strong><br>
      <span style="color: #6b7280; font-size: 13px;">${data.senderTitle || "Talent Acquisition"}</span>
    </p>
  `;

  return getEmailWrapper(content, data.companyName, data.companyEmail, data.companyPhone, data.companyWebsite, data.companyLogoUrl);
}

// Interview Rescheduled Template
export function generateInterviewRescheduledEmail(data: RescheduleTemplateData): string {
  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Interview Rescheduled</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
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
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <p style="margin: 0 0 16px 0; color: #111827; font-size: 15px; font-weight: 600;">Complete Interview Details</p>
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width: 100%;">
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px; width: 100px;">Date</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.interviewDate}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Time</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.interviewTime}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Duration</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.interviewDuration}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Format</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.interviewType}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Interviewer</td>
              <td style="padding: 8px 0; color: #111827; font-size: 14px;">${data.interviewerName}</td>
            </tr>
          </table>
          ${data.meetingUrl ? `
          <div style="margin-top: 20px;">
            <a href="${data.meetingUrl}" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 500; font-size: 14px;">
              Join Interview
            </a>
          </div>
          ` : ""}
        </td>
      </tr>
    </table>

    <p style="margin: 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      We apologize for any inconvenience this may cause. Please confirm your availability for the new time by replying to this email.
    </p>

    <p style="margin: 24px 0 0 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #111827;">${data.senderName || "The Hiring Team"}</strong><br>
      <span style="color: #6b7280; font-size: 13px;">${data.senderTitle || "Talent Acquisition"}</span>
    </p>
  `;

  return getEmailWrapper(content, data.companyName, data.companyEmail, data.companyPhone, data.companyWebsite, data.companyLogoUrl);
}

// Interview Cancelled Template
export function generateInterviewCancelledEmail(data: CancellationTemplateData): string {
  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Interview Cancelled</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    <p style="margin: 0 0 24px 0; color: #374151; font-size: 15px; line-height: 1.6;">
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

    <p style="margin: 0 0 0 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #111827;">${data.senderName || "The Hiring Team"}</strong>
    </p>
  `;

  return getEmailWrapper(content, data.companyName, data.companyEmail, data.companyPhone, data.companyWebsite, data.companyLogoUrl);
}

// Application Update / Rejection Template
export function generateApplicationUpdateEmail(data: RejectionTemplateData): string {
  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Application Update</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Thank you for your interest in the <strong>${data.jobTitle}</strong> position at ${data.companyName || "SecureMax"} and for taking the time to apply.
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      ${data.rejectionMessage || "After careful consideration, we have decided to move forward with other candidates whose experience more closely matches our current requirements."}
    </p>

    <p style="margin: 0 0 24px 0; color: #374151; font-size: 15px; line-height: 1.6;">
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
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <p style="margin: 0 0 16px 0; color: #111827; font-size: 15px; font-weight: 600;">What's Next?</p>
          <ul style="margin: 0; padding-left: 20px; color: #374151; font-size: 14px; line-height: 1.8;">
            <li>Keep an eye on our careers page for new opportunities</li>
            <li>Follow us on LinkedIn for company updates</li>
            <li>Feel free to apply for other positions that match your skills</li>
          </ul>
        </td>
      </tr>
    </table>

    <p style="margin: 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      We wish you the best of luck in your career journey and hope our paths may cross again in the future.
    </p>

    <p style="margin: 24px 0 0 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #111827;">${data.senderName || "The Hiring Team"}</strong><br>
      <span style="color: #6b7280; font-size: 13px;">${data.senderTitle || "Talent Acquisition"}</span>
    </p>
  `;

  return getEmailWrapper(content, data.companyName, data.companyEmail, data.companyPhone, data.companyWebsite, data.companyLogoUrl);
}

// Initial Acknowledgement Template
export function generateInitialAcknowledgementEmail(data: EmailTemplateData): string {
  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Application Received</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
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
    <p style="margin: 24px 0 16px 0; color: #111827; font-size: 15px; font-weight: 600;">What Happens Next?</p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px;">
      <tr>
        <td style="padding: 24px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width: 100%;">
            <tr>
              <td style="padding: 8px 0; vertical-align: top; width: 40px;">
                <span style="background-color: #2563eb; color: white; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">1</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">Application Review</strong><br>
                <span style="color: #6b7280;">Our team will carefully review your application (2-5 business days)</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #e5e7eb; color: #6b7280; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">2</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">Initial Screening</strong><br>
                <span style="color: #6b7280;">If selected, we'll reach out for an initial conversation</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #e5e7eb; color: #6b7280; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">3</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">Interview Process</strong><br>
                <span style="color: #6b7280;">Meet with our team to discuss your experience and the role</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <p style="margin: 24px 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      In the meantime, feel free to explore our website to learn more about our company culture and values.
    </p>

    <p style="margin: 24px 0 0 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #111827;">${data.senderName || "The Hiring Team"}</strong><br>
      <span style="color: #6b7280; font-size: 13px;">${data.senderTitle || "Talent Acquisition"}</span>
    </p>
  `;

  return getEmailWrapper(content, data.companyName, data.companyEmail, data.companyPhone, data.companyWebsite, data.companyLogoUrl);
}

// General Email Template (for custom messages)
export function generateGeneralEmail(data: EmailTemplateData & { subject: string; messageBody: string }): string {
  // Convert plain text to HTML paragraphs
  const htmlBody = data.messageBody
    .split('\n\n')
    .map(paragraph => `<p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">${paragraph.replace(/\n/g, '<br>')}</p>`)
    .join('');

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">${data.subject}</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${data.candidateName},
    </p>

    ${htmlBody}

    <p style="margin: 24px 0 0 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #111827;">${data.senderName || "The Hiring Team"}</strong><br>
      <span style="color: #6b7280; font-size: 13px;">${data.senderTitle || "Talent Acquisition"}</span>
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

export type EmailTemplateType = keyof typeof EMAIL_TEMPLATE_TYPES;
