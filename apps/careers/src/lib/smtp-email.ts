/**
 * Gmail SMTP Email Service
 * Professional HTML Email Templates matching SecureMax branding
 */

import nodemailer from "nodemailer";

// Create reusable transporter
let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter {
  if (transporter) return transporter;

  const host = process.env.EMAIL_HOST;
  const port = parseInt(process.env.EMAIL_PORT || "587");
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;

  if (!host || !user || !pass) {
    throw new Error("Email configuration missing. Set EMAIL_HOST, EMAIL_USER, EMAIL_PASS in .env");
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
  });

  return transporter;
}

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

// Professional email wrapper matching SecureMax branding
const getEmailWrapper = (content: string, title: string) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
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
                    <span style="font-size: 20px; font-weight: 600; color: #111827;">SecureMax</span>
                  </td>
                  <td style="text-align: right; color: #6b7280; font-size: 14px; vertical-align: middle;">
                    Candidate Portal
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
          This email was sent regarding your SecureMax Careers account.<br>
          &copy; ${new Date().getFullYear()} SecureMax. All rights reserved.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
`;

/**
 * Send an email via Gmail SMTP
 */
export async function sendEmail(options: SendEmailOptions): Promise<boolean> {
  try {
    const transport = getTransporter();
    const from = process.env.EMAIL_FROM || process.env.EMAIL_USER;

    await transport.sendMail({
      from,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text || options.html.replace(/<[^>]*>/g, ""),
    });

    console.log(`[Email] Sent to ${options.to}: ${options.subject}`);
    return true;
  } catch (error) {
    console.error("[Email] Failed to send:", error);
    return false;
  }
}

/**
 * Send email verification email
 */
export async function sendVerificationEmail(
  email: string,
  name: string,
  verificationToken: string
): Promise<boolean> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const verificationUrl = `${appUrl}/portal/verify-email?token=${verificationToken}`;

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Verify Your Email</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${name},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Welcome to SecureMax Careers! To complete your registration and access your candidate portal, please verify your email address.
    </p>

    <!-- Action Box -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <p style="margin: 0 0 16px 0; color: #1e40af; font-size: 14px; font-weight: 600;">
            Action Required
          </p>
          <p style="margin: 0 0 20px 0; color: #1e3a8a; font-size: 14px; line-height: 1.6;">
            Click the button below to verify your email address and activate your account.
          </p>
          <a href="${verificationUrl}" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 500; font-size: 14px;">
            Verify Email Address
          </a>
        </td>
      </tr>
    </table>

    <!-- Alternative Link -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 16px;">
          <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 13px;">
            <strong style="color: #111827;">Can't click the button?</strong> Copy and paste this link into your browser:
          </p>
          <p style="margin: 0; color: #2563eb; font-size: 13px; word-break: break-all;">
            ${verificationUrl}
          </p>
        </td>
      </tr>
    </table>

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
                <strong style="color: #111827;">Complete Your Profile</strong><br>
                <span style="color: #6b7280;">Upload your CV and fill in your details</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; vertical-align: top;">
                <span style="background-color: #e5e7eb; color: #6b7280; width: 24px; height: 24px; border-radius: 50%; display: inline-block; text-align: center; line-height: 24px; font-size: 12px; font-weight: bold;">3</span>
              </td>
              <td style="padding: 8px 0; color: #374151; font-size: 14px;">
                <strong style="color: #111827;">Browse & Apply</strong><br>
                <span style="color: #6b7280;">Explore open positions and submit applications</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- Expiry Notice -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #fffbeb; border-left: 3px solid #f59e0b; margin: 24px 0;">
      <tr>
        <td style="padding: 12px 16px;">
          <p style="margin: 0; color: #92400e; font-size: 13px;">
            <strong>Note:</strong> This verification link will expire in 24 hours. If you didn't create an account, you can safely ignore this email.
          </p>
        </td>
      </tr>
    </table>

    <p style="margin: 24px 0 0 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #111827;">The SecureMax Team</strong><br>
      <span style="color: #6b7280; font-size: 13px;">Talent Acquisition</span>
    </p>
  `;

  const html = getEmailWrapper(content, "Verify Your Email - SecureMax");

  return sendEmail({
    to: email,
    subject: "Verify your email - SecureMax Careers",
    html,
  });
}

/**
 * Send password reset email
 */
export async function sendPasswordResetEmail(
  email: string,
  name: string,
  resetToken: string
): Promise<boolean> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const resetUrl = `${appUrl}/portal/reset-password?token=${resetToken}`;

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Reset Your Password</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${name},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      We received a request to reset your password for your SecureMax Careers account. If you didn't make this request, you can safely ignore this email.
    </p>

    <!-- Action Box -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <p style="margin: 0 0 16px 0; color: #991b1b; font-size: 14px; font-weight: 600;">
            Password Reset Request
          </p>
          <p style="margin: 0 0 20px 0; color: #7f1d1d; font-size: 14px; line-height: 1.6;">
            Click the button below to create a new password for your account.
          </p>
          <a href="${resetUrl}" style="display: inline-block; background-color: #dc2626; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 500; font-size: 14px;">
            Reset Password
          </a>
        </td>
      </tr>
    </table>

    <!-- Alternative Link -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 16px;">
          <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 13px;">
            <strong style="color: #111827;">Can't click the button?</strong> Copy and paste this link into your browser:
          </p>
          <p style="margin: 0; color: #2563eb; font-size: 13px; word-break: break-all;">
            ${resetUrl}
          </p>
        </td>
      </tr>
    </table>

    <!-- Security Tips -->
    <p style="margin: 24px 0 16px 0; color: #111827; font-size: 15px; font-weight: 600;">Security Tips</p>
    <ul style="margin: 0; padding-left: 20px; color: #374151; font-size: 14px; line-height: 1.8;">
      <li>Choose a strong, unique password</li>
      <li>Don't reuse passwords from other sites</li>
      <li>Consider using a password manager</li>
      <li>Never share your password with anyone</li>
    </ul>

    <!-- Expiry Notice -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #fffbeb; border-left: 3px solid #f59e0b; margin: 24px 0;">
      <tr>
        <td style="padding: 12px 16px;">
          <p style="margin: 0; color: #92400e; font-size: 13px;">
            <strong>Important:</strong> This password reset link will expire in 1 hour. If you didn't request this reset, please contact our support team immediately.
          </p>
        </td>
      </tr>
    </table>

    <p style="margin: 24px 0 0 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #111827;">The SecureMax Team</strong><br>
      <span style="color: #6b7280; font-size: 13px;">Talent Acquisition</span>
    </p>
  `;

  const html = getEmailWrapper(content, "Reset Your Password - SecureMax");

  return sendEmail({
    to: email,
    subject: "Reset your password - SecureMax Careers",
    html,
  });
}

/**
 * Send password reset confirmation email
 */
export async function sendPasswordResetConfirmationEmail(
  email: string,
  name: string
): Promise<boolean> {
  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">Password Changed Successfully</h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Dear ${name},
    </p>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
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
            Your account password was changed on ${new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })} at ${new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}.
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
    <p style="margin: 24px 0 16px 0; color: #111827; font-size: 15px; font-weight: 600;">Security Reminders</p>
    <ul style="margin: 0; padding-left: 20px; color: #374151; font-size: 14px; line-height: 1.8;">
      <li>Never share your password with anyone</li>
      <li>Use unique passwords for different accounts</li>
      <li>Be cautious of phishing emails asking for your credentials</li>
      <li>If you notice any suspicious activity, contact us immediately</li>
    </ul>

    <p style="margin: 24px 0 0 0; color: #374151; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #111827;">The SecureMax Team</strong><br>
      <span style="color: #6b7280; font-size: 13px;">Talent Acquisition</span>
    </p>
  `;

  const html = getEmailWrapper(content, "Password Changed - SecureMax");

  return sendEmail({
    to: email,
    subject: "Your password has been changed - SecureMax Careers",
    html,
  });
}

/**
 * Test email configuration
 */
export async function testEmailConnection(): Promise<boolean> {
  try {
    const transport = getTransporter();
    await transport.verify();
    console.log("[Email] SMTP connection verified successfully");
    return true;
  } catch (error) {
    console.error("[Email] SMTP connection failed:", error);
    return false;
  }
}
