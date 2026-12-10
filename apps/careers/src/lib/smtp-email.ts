/**
 * Gmail SMTP Email Service for Candidate Portal
 * Professional HTML Email Templates matching SecureMax branding
 *
 * Uses shared email core from @apex-talent/utils/email
 */

import {
  sendEmail as sharedSendEmail,
  getEmailWrapper,
  createActionBox,
  createAlternativeLinkBox,
  createNoticeBox,
  createSignature,
  type SendEmailOptions,
} from "@apex-talent/utils/email";

// Re-export core functions
export { testEmailConnection } from "@apex-talent/utils/email";

// Re-export sendEmail
export async function sendEmail(options: SendEmailOptions): Promise<void> {
  await sharedSendEmail(options);
}

/**
 * Send email verification email (Candidate Portal)
 * @throws Error if email fails to send
 */
export async function sendVerificationEmail(
  email: string,
  name: string,
  verificationToken: string
): Promise<void> {
  const appUrl = process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";
  const verificationUrl = `${appUrl}/portal/verify-email?token=${verificationToken}`;

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #0b0b0f; font-size: 20px; font-weight: 600;">Verify Your Email</h2>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Dear ${escapeHtml(name)},
    </p>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Welcome to SecureMax Careers! To complete your registration and access your candidate portal, please verify your email address.
    </p>

    ${createActionBox(
      "Action Required",
      "Click the button below to verify your email address and activate your account.",
      "Verify Email Address",
      verificationUrl,
      "brand"
    )}

    ${createAlternativeLinkBox(verificationUrl)}

    <!-- What's Next Section -->
    <p style="margin: 24px 0 16px 0; color: #0b0b0f; font-size: 15px; font-weight: 600;">What's Next?</p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f4f4f6; border: 1px solid #e2e2e6; border-radius: 8px;">
      <tr>
        <td style="padding: 24px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width: 100%;">
            <tr>
              <td style="padding: 8px 0; vertical-align: top; width: 40px;">
                <span style="background-color: #c8161d; color: white; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">1</span>
              </td>
              <td style="padding: 8px 0; color: #3a3a42; font-size: 14px;">
                <strong style="color: #0b0b0f;">Verify Email</strong><br>
                <span style="color: #5c5c66;">Click the link above to confirm your email</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #e2e2e6; color: #5c5c66; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">2</span>
              </td>
              <td style="padding: 8px 0; color: #3a3a42; font-size: 14px;">
                <strong style="color: #0b0b0f;">Complete Your Profile</strong><br>
                <span style="color: #5c5c66;">Upload your CV and fill in your details</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #e2e2e6; color: #5c5c66; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">3</span>
              </td>
              <td style="padding: 8px 0; color: #3a3a42; font-size: 14px;">
                <strong style="color: #0b0b0f;">Browse & Apply</strong><br>
                <span style="color: #5c5c66;">Explore open positions and submit applications</span>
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

  const html = getEmailWrapper(content, "Verify Your Email - SecureMax Talent", { portalType: "candidate" });

  await sendEmail({
    to: email,
    subject: "Verify your email - SecureMax Talent Careers",
    html,
  });
}

/**
 * Send password reset email (Candidate Portal)
 * @throws Error if email fails to send
 */
export async function sendPasswordResetEmail(
  email: string,
  name: string,
  resetToken: string
): Promise<void> {
  const appUrl = process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";
  const resetUrl = `${appUrl}/portal/reset-password?token=${resetToken}`;

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #0b0b0f; font-size: 20px; font-weight: 600;">Reset Your Password</h2>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Dear ${escapeHtml(name)},
    </p>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      We received a request to reset your password for your SecureMax Careers account. If you didn't make this request, you can safely ignore this email.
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
    <p style="margin: 24px 0 16px 0; color: #0b0b0f; font-size: 15px; font-weight: 600;">Security Tips</p>
    <ul style="margin: 0; padding-left: 20px; color: #3a3a42; font-size: 14px; line-height: 1.8;">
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

  const html = getEmailWrapper(content, "Reset Your Password - SecureMax Talent", { portalType: "candidate" });

  await sendEmail({
    to: email,
    subject: "Reset your password - SecureMax Talent Careers",
    html,
  });
}

/**
 * Send password reset confirmation email (Candidate Portal)
 * @throws Error if email fails to send
 */
export async function sendPasswordResetConfirmationEmail(
  email: string,
  name: string
): Promise<void> {
  const formattedDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #0b0b0f; font-size: 20px; font-weight: 600;">Password Changed Successfully</h2>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Dear ${escapeHtml(name)},
    </p>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Your password for your SecureMax Careers account has been successfully changed.
    </p>

    <!-- Success Box -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <p style="margin: 0 0 8px 0; color: #166534; font-size: 14px; font-weight: 600;">
            Password Updated
          </p>
          <p style="margin: 0; color: #15803d; font-size: 14px; line-height: 1.6;">
            Your account password was changed on ${formattedDate} at ${formattedTime}.
          </p>
        </td>
      </tr>
    </table>

    <!-- Security Warning -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #fef2f2; border-left: 3px solid #dc2626; margin: 24px 0;">
      <tr>
        <td style="padding: 16px;">
          <p style="margin: 0 0 8px 0; color: #991b1b; font-size: 14px; font-weight: 600;">
            Wasn't you?
          </p>
          <p style="margin: 0; color: #7f1d1d; font-size: 13px; line-height: 1.6;">
            If you didn't make this change, your account may have been compromised. Please reply to this email immediately or contact our support team. We recommend changing your password right away and enabling additional security measures.
          </p>
        </td>
      </tr>
    </table>

    <!-- Security Tips -->
    <p style="margin: 24px 0 16px 0; color: #0b0b0f; font-size: 15px; font-weight: 600;">Security Reminders</p>
    <ul style="margin: 0; padding-left: 20px; color: #3a3a42; font-size: 14px; line-height: 1.8;">
      <li>Never share your password with anyone</li>
      <li>Use unique passwords for different accounts</li>
      <li>Be cautious of phishing emails asking for your credentials</li>
      <li>If you notice any suspicious activity, contact us immediately</li>
    </ul>

    ${createSignature()}
  `;

  const html = getEmailWrapper(content, "Password Changed - SecureMax Talent", { portalType: "candidate" });

  await sendEmail({
    to: email,
    subject: "Your password has been changed - SecureMax Talent Careers",
    html,
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Auto-reply sent the moment someone applies (portal or guest).
 * @throws Error if email fails to send
 */
export async function sendApplicationReceivedEmail(params: {
  email: string;
  name: string;
  jobTitle: string;
  companyName: string;
  hasPortalAccount: boolean;
}): Promise<void> {
  const appUrl = process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";
  const name = escapeHtml(params.name);
  const jobTitle = escapeHtml(params.jobTitle);
  const companyName = escapeHtml(params.companyName);

  const trackingBox = params.hasPortalAccount
    ? createActionBox(
        "Track your application",
        "You can follow every step of your application in your candidate portal.",
        "Open my portal",
        `${appUrl}/portal`,
        "brand"
      )
    : createNoticeBox(
        `Want to follow your application online? <a href="${appUrl}/portal/login" style="color: #c8161d;">Sign in with this email address</a>. We'll send you a code, no password needed.`,
        "info"
      );

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #0b0b0f; font-size: 20px; font-weight: 600;">We received your application</h2>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Dear ${name},
    </p>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Thank you for applying for the <strong>${jobTitle}</strong> position at ${companyName}. Your application has reached our talent team.
    </p>

    <p style="margin: 0 0 16px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      We review every application carefully. If your experience matches what we are looking for, a member of our team will contact you about next steps.
    </p>

    ${trackingBox}

    ${createSignature()}
  `;

  const html = getEmailWrapper(content, `Application received - ${jobTitle}`, {
    portalType: "candidate",
    companyName: params.companyName,
  });

  await sendEmail({
    to: params.email,
    subject: `We received your application - ${params.jobTitle}`,
    html,
  });
}

/**
 * Sign-in code for the careers site. Works for new and returning candidates alike.
 * @throws Error if email fails to send
 */
export async function sendLoginCodeEmail(email: string, code: string, validForMinutes: number): Promise<void> {
  const digits = escapeHtml(code);

  const content = `
    <h2 style="margin: 0 0 12px 0; color: #0b0b0f; font-size: 20px; font-weight: 600;">Your sign-in code</h2>
    <p style="margin: 0 0 24px 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Enter this code on the SecureMax Careers sign-in page. It works for ${validForMinutes} minutes.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin: 0 0 24px 0;">
      <tr>
        <td style="padding: 18px 28px; background-color: #f4f4f6; border: 1px solid #e2e2e6; border-radius: 12px; font-family: 'SF Mono', Menlo, Consolas, monospace; font-size: 32px; font-weight: 700; letter-spacing: 10px; color: #0b0b0f;">
          ${digits}
        </td>
      </tr>
    </table>
    <p style="margin: 0; color: #5c5c66; font-size: 14px; line-height: 1.6;">
      If you didn't try to sign in, you can ignore this email. Nobody can get into your account without the code.
    </p>
  `;

  const html = getEmailWrapper(content, `${digits} is your SecureMax Careers code`, { portalType: "candidate" });

  await sendEmail({
    to: email,
    subject: `${code} is your SecureMax Careers code`,
    html,
  });
}
