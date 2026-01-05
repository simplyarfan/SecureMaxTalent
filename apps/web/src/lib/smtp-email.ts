/**
 * Gmail SMTP Email Service for HR Portal
 * Professional HTML Email Templates matching SecureMax branding
 *
 * Uses shared email core from @apex-talent/utils/email
 */

import {
  sendEmail as sharedSendEmail,
  getEmailWrapper,
  testEmailConnection as sharedTestEmailConnection,
  createActionBox,
  createAlternativeLinkBox,
  createNoticeBox,
  createSignature,
  type SendEmailOptions,
} from "@apex-talent/utils/email";

// Re-export core functions
export { testEmailConnection } from "@apex-talent/utils/email";

// Re-export sendEmail with HR portal type
export async function sendEmail(options: SendEmailOptions): Promise<boolean> {
  return sharedSendEmail(options);
}

/**
 * Send email verification email (HR Portal)
 */
export async function sendVerificationEmail(
  email: string,
  name: string,
  verificationToken: string
): Promise<boolean> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const verificationUrl = `${appUrl}/verify-email?token=${verificationToken}`;

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Verify Your Email</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${name},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Welcome to SecureMax! To complete your registration and access the HR platform, please verify your email address.
    </p>

    ${createActionBox(
      "Action Required",
      "Click the button below to verify your email address and activate your account.",
      "Verify Email Address",
      verificationUrl,
      "blue"
    )}

    ${createAlternativeLinkBox(verificationUrl)}

    <!-- What's Next Section -->
    <p style="margin: 24px 0 16px 0; color: #111827; font-size: 15px; font-weight: 600;">What's Next?</p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px;">
      <tr>
        <td style="padding: 24px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width: 100%;">
            <tr>
              <td style="padding: 8px 0; vertical-align: top; width: 40px;">
                <span style="background-color: #2563eb; color: white; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">1</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">Verify Email</strong><br>
                <span style="color: #6b7280;">Click the link above to confirm your email</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #e5e7eb; color: #6b7280; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">2</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">Access Dashboard</strong><br>
                <span style="color: #6b7280;">Sign in to your HR dashboard</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #e5e7eb; color: #6b7280; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">3</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">Start Recruiting</strong><br>
                <span style="color: #6b7280;">Post jobs and manage candidates</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    ${createNoticeBox(
      "<strong>Note:</strong> This verification link will expire in 24 hours. If you didn't create an account, you can safely ignore this email.",
      "warning"
    )}

    ${createSignature()}
  `;

  const html = getEmailWrapper(content, "Verify Your Email - SecureMax", { portalType: "hr" });

  return sendEmail({
    to: email,
    subject: "Verify your email - SecureMax",
    html,
  });
}

/**
 * Send password reset email (HR Portal)
 */
export async function sendPasswordResetEmail(
  email: string,
  name: string,
  resetToken: string
): Promise<boolean> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const resetUrl = `${appUrl}/reset-password?token=${resetToken}`;

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Reset Your Password</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${name},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      We received a request to reset your password for your SecureMax account. If you didn't make this request, you can safely ignore this email.
    </p>

    ${createActionBox(
      "Password Reset Request",
      "Click the button below to create a new password for your account.",
      "Reset Password",
      resetUrl,
      "red"
    )}

    ${createAlternativeLinkBox(resetUrl)}

    <!-- Security Tips -->
    <p style="margin: 24px 0 16px 0; color: #111827; font-size: 15px; font-weight: 600;">Security Tips</p>
    <ul style="margin: 0; padding-left: 20px; color: #374151; font-size: 14px; line-height: 1.8;">
      <li>Choose a strong, unique password</li>
      <li>Don't reuse passwords from other sites</li>
      <li>Consider using a password manager</li>
      <li>Never share your password with anyone</li>
    </ul>

    ${createNoticeBox(
      "<strong>Important:</strong> This password reset link will expire in 1 hour. If you didn't request this reset, please contact our support team immediately.",
      "warning"
    )}

    ${createSignature()}
  `;

  const html = getEmailWrapper(content, "Reset Your Password - SecureMax", { portalType: "hr" });

  return sendEmail({
    to: email,
    subject: "Reset your password - SecureMax",
    html,
  });
}

/**
 * Send welcome email after verification (HR Portal)
 */
export async function sendWelcomeEmail(
  email: string,
  name: string
): Promise<boolean> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const loginUrl = `${appUrl}/login`;

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Welcome to SecureMax!</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${name},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Congratulations! Your email has been verified and your SecureMax account is now active. You're all set to start using our HR platform to streamline your recruitment process.
    </p>

    ${createActionBox(
      "Account Activated",
      "Your account is ready to use. Access your dashboard to start managing your talent acquisition.",
      "Go to Dashboard",
      loginUrl,
      "green"
    )}

    <!-- Features Section -->
    <p style="margin: 24px 0 16px 0; color: #111827; font-size: 15px; font-weight: 600;">What You Can Do</p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px;">
      <tr>
        <td style="padding: 24px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width: 100%;">
            <tr>
              <td style="padding: 8px 0; vertical-align: top; width: 40px;">
                <span style="background-color: #2563eb; color: white; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">1</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">Post Job Listings</strong><br>
                <span style="color: #6b7280;">Create and publish job openings</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #2563eb; color: white; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">2</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">Manage Candidates</strong><br>
                <span style="color: #6b7280;">Track applications through your pipeline</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #2563eb; color: white; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">3</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">Schedule Interviews</strong><br>
                <span style="color: #6b7280;">Coordinate with calendar integration</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #2563eb; color: white; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">4</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">AI-Powered Matching</strong><br>
                <span style="color: #6b7280;">Get intelligent candidate recommendations</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    ${createNoticeBox(
      "<strong>Need Help?</strong> Our support team is here to assist you. Contact us at support@securemaxtech.com",
      "info"
    )}

    ${createSignature("The SecureMax Team", "Welcome aboard!")}
  `;

  const html = getEmailWrapper(content, "Welcome to SecureMax!", { portalType: "hr" });

  return sendEmail({
    to: email,
    subject: "Welcome to SecureMax!",
    html,
  });
}

/**
 * Send application confirmation email to applicant
 */
export async function sendApplicationConfirmationEmail(
  email: string,
  name: string,
  jobTitle: string,
  companyName: string,
  jobLocation?: string,
  portalUrl?: string
): Promise<boolean> {
  const appUrl = process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";
  const statusUrl = portalUrl || `${appUrl}/portal/applications`;
  const formattedDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Application Received</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${name},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Thank you for your interest in the <strong>${jobTitle}</strong> position${jobLocation ? ` in ${jobLocation}` : ""} at ${companyName}. We are pleased to confirm that your application was successfully received.
    </p>

    <!-- Application Details Box -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <p style="margin: 0 0 16px 0; color: #1e40af; font-size: 14px; font-weight: 600;">
            Application Details
          </p>
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width: 100%;">
            <tr>
              <td style="padding: 6px 0; color: #6b7280; font-size: 13px; width: 120px;">Position:</td>
              <td style="padding: 6px 0; color: #111827; font-size: 14px; font-weight: 500;">${jobTitle}</td>
            </tr>
            ${jobLocation ? `
            <tr>
              <td style="padding: 6px 0; color: #6b7280; font-size: 13px;">Location:</td>
              <td style="padding: 6px 0; color: #111827; font-size: 14px; font-weight: 500;">${jobLocation}</td>
            </tr>
            ` : ""}
            <tr>
              <td style="padding: 6px 0; color: #6b7280; font-size: 13px;">Date Received:</td>
              <td style="padding: 6px 0; color: #111827; font-size: 14px; font-weight: 500;">${formattedDate}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #6b7280; font-size: 13px;">Status:</td>
              <td style="padding: 6px 0;">
                <span style="display: inline-block; background-color: #dcfce7; color: #166534; padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: 500;">Received</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- What's Next Section -->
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
                <span style="color: #6b7280;">Our team will review your qualifications</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #e5e7eb; color: #6b7280; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">2</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">Initial Screening</strong><br>
                <span style="color: #6b7280;">If shortlisted, we'll contact you for next steps</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #e5e7eb; color: #6b7280; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">3</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">Interview Process</strong><br>
                <span style="color: #6b7280;">Schedule interviews with the hiring team</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- CTA Button -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 24px 0;">
      <tr>
        <td align="center">
          <a href="${statusUrl}" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 500; font-size: 14px;">
            View Application Status
          </a>
        </td>
      </tr>
    </table>

    ${createNoticeBox(
      "<strong>Note:</strong> Due to the volume of applications, the review process may take 1-2 weeks. We appreciate your patience and will keep you informed of your application status.",
      "warning"
    )}

    <p style="margin: 24px 0 0 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #111827;">${companyName} Talent Acquisition Team</strong>
    </p>
  `;

  const html = getEmailWrapper(content, `Application Received - ${jobTitle}`, { portalType: "hr" });

  return sendEmail({
    to: email,
    subject: `Application Received - ${jobTitle} at ${companyName}`,
    html,
  });
}

/**
 * Status display names for user-friendly emails
 */
const STATUS_DISPLAY_NAMES: Record<string, string> = {
  NEW: "Received",
  SCREENING: "Under Review",
  INTERVIEW: "Interview Stage",
  ASSESSMENT: "Assessment Stage",
  OFFER: "Offer Stage",
  HIRED: "Hired",
  REJECTED: "Not Selected",
  WITHDRAWN: "Withdrawn",
};

/**
 * Send application status update email to applicant
 */
export async function sendApplicationStatusUpdateEmail(
  email: string,
  name: string,
  jobTitle: string,
  companyName: string,
  newStatus: string,
  additionalMessage?: string
): Promise<boolean> {
  const statusDisplay = STATUS_DISPLAY_NAMES[newStatus] || newStatus;
  const isPositive = ["SCREENING", "INTERVIEW", "ASSESSMENT", "OFFER", "HIRED"].includes(newStatus);
  const isRejection = newStatus === "REJECTED";

  // Skip email for certain statuses
  if (newStatus === "NEW" || newStatus === "WITHDRAWN") {
    return true;
  }

  let statusMessage = "";
  let nextStepsHtml = "";
  let statusColor = "#6b7280";
  let statusBgColor = "#f3f4f6";

  if (isRejection) {
    statusMessage = `After careful consideration, we have decided to move forward with other candidates for the <strong>${jobTitle}</strong> position.`;
    statusColor = "#dc2626";
    statusBgColor = "#fef2f2";
    nextStepsHtml = `
      <p style="margin: 0 0 16px 0; color: #374151; font-size: 14px; line-height: 1.6;">
        We encourage you to apply for other positions at ${companyName} that match your skills and experience.
        Thank you for your interest in joining our team, and we wish you the best in your career endeavors.
      </p>
    `;
  } else if (newStatus === "SCREENING") {
    statusMessage = `Great news! Your application for the <strong>${jobTitle}</strong> position is now under review by our team.`;
    statusColor = "#2563eb";
    statusBgColor = "#eff6ff";
    nextStepsHtml = `
      <p style="margin: 0 0 16px 0; color: #374151; font-size: 14px; line-height: 1.6;">
        Our recruiters are carefully reviewing your qualifications. If your profile matches our requirements,
        we'll reach out to schedule the next steps. This typically takes 1-2 weeks.
      </p>
    `;
  } else if (newStatus === "INTERVIEW") {
    statusMessage = `Exciting news! You've been selected to move forward to the interview stage for the <strong>${jobTitle}</strong> position.`;
    statusColor = "#059669";
    statusBgColor = "#ecfdf5";
    nextStepsHtml = `
      <p style="margin: 0 0 16px 0; color: #374151; font-size: 14px; line-height: 1.6;">
        Our team will reach out shortly to schedule your interview. Please ensure your contact information is up to date.
      </p>
    `;
  } else if (newStatus === "ASSESSMENT") {
    statusMessage = `You've progressed to the assessment stage for the <strong>${jobTitle}</strong> position!`;
    statusColor = "#7c3aed";
    statusBgColor = "#f5f3ff";
    nextStepsHtml = `
      <p style="margin: 0 0 16px 0; color: #374151; font-size: 14px; line-height: 1.6;">
        You'll receive assessment details separately. Please complete the assessment within the specified timeframe.
      </p>
    `;
  } else if (newStatus === "OFFER") {
    statusMessage = `Congratulations! We're preparing an offer for you for the <strong>${jobTitle}</strong> position!`;
    statusColor = "#059669";
    statusBgColor = "#ecfdf5";
    nextStepsHtml = `
      <p style="margin: 0 0 16px 0; color: #374151; font-size: 14px; line-height: 1.6;">
        Our HR team will contact you soon with the offer details. We're excited to potentially welcome you to our team!
      </p>
    `;
  } else if (newStatus === "HIRED") {
    statusMessage = `Welcome to ${companyName}! We're thrilled to have you join us for the <strong>${jobTitle}</strong> position.`;
    statusColor = "#059669";
    statusBgColor = "#ecfdf5";
    nextStepsHtml = `
      <p style="margin: 0 0 16px 0; color: #374151; font-size: 14px; line-height: 1.6;">
        Our HR team will be in touch with onboarding details and next steps. We can't wait to work with you!
      </p>
    `;
  } else {
    statusMessage = `Your application for the <strong>${jobTitle}</strong> position has been updated.`;
    nextStepsHtml = `
      <p style="margin: 0 0 16px 0; color: #374151; font-size: 14px; line-height: 1.6;">
        Our team will contact you with more information about the next steps.
      </p>
    `;
  }

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Application Update</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${name},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      ${statusMessage}
    </p>

    <!-- Status Badge -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 24px 0;">
      <tr>
        <td align="center">
          <span style="display: inline-block; background-color: ${statusBgColor}; color: ${statusColor}; padding: 12px 24px; border-radius: 24px; font-size: 14px; font-weight: 600; border: 1px solid ${statusColor}20;">
            Status: ${statusDisplay}
          </span>
        </td>
      </tr>
    </table>

    <!-- What's Next Section -->
    <p style="margin: 24px 0 16px 0; color: #111827; font-size: 15px; font-weight: 600;">What's Next?</p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px;">
      <tr>
        <td style="padding: 24px;">
          ${nextStepsHtml}
        </td>
      </tr>
    </table>

    ${additionalMessage ? `
    <!-- Additional Message -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f0f9ff; border-left: 3px solid #3b82f6; margin: 24px 0;">
      <tr>
        <td style="padding: 16px;">
          <p style="margin: 0 0 8px 0; color: #1e40af; font-size: 13px; font-weight: 600;">Note from the team:</p>
          <p style="margin: 0; color: #374151; font-size: 14px; line-height: 1.6;">
            ${additionalMessage}
          </p>
        </td>
      </tr>
    </table>
    ` : ""}

    <p style="margin: 24px 0 0 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #111827;">${companyName} Talent Acquisition Team</strong>
    </p>
  `;

  const subjectPrefix = isRejection ? "Application Update" : isPositive ? "Good News" : "Application Update";
  const html = getEmailWrapper(content, `${subjectPrefix} - ${jobTitle}`, { portalType: "hr" });

  return sendEmail({
    to: email,
    subject: `${subjectPrefix}: ${jobTitle} at ${companyName}`,
    html,
  });
}
