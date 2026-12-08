/**
 * Shared Email Service
 *
 * Core email infrastructure for SecureMax Talent ATS.
 * Provides SMTP transport and branded email wrapper.
 *
 * @module @apex-talent/utils/email
 *
 * @example
 * import { sendEmail, getEmailWrapper, createEmailTransporter } from '@apex-talent/utils/email';
 *
 * const html = getEmailWrapper(content, 'Welcome', { portalType: 'hr' });
 * await sendEmail({ to: 'user@example.com', subject: 'Welcome', html });
 */

import * as nodemailer from "nodemailer";

// ============================================
// Types
// ============================================

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
}

export interface EmailConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from?: string;
}

export interface EmailWrapperOptions {
  /** Type of portal - affects header text */
  portalType?: "hr" | "candidate";
  /** Custom company name */
  companyName?: string;
  /** Custom footer text */
  footerText?: string;
}

// ============================================
// Transporter Management
// ============================================

let transporter: nodemailer.Transporter | null = null;

/**
 * Get email configuration from environment variables
 */
export function getEmailConfig(): EmailConfig {
  const host = process.env.EMAIL_HOST;
  const port = parseInt(process.env.EMAIL_PORT || "587");
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;

  if (!host || !user || !pass) {
    throw new Error(
      "Email configuration missing. Set EMAIL_HOST, EMAIL_USER, EMAIL_PASS in .env"
    );
  }

  return {
    host,
    port,
    user,
    pass,
    from: process.env.EMAIL_FROM || user,
  };
}

/**
 * Create or get cached email transporter
 */
export function createEmailTransporter(config?: EmailConfig): nodemailer.Transporter {
  if (transporter) return transporter;

  const emailConfig = config || getEmailConfig();

  transporter = nodemailer.createTransport({
    host: emailConfig.host,
    port: emailConfig.port,
    secure: emailConfig.port === 465,
    auth: {
      user: emailConfig.user,
      pass: emailConfig.pass,
    },
  });

  return transporter;
}

/**
 * Reset transporter (useful for testing)
 */
export function resetTransporter(): void {
  transporter = null;
}

// ============================================
// Email Wrapper
// ============================================

// SecureMax logo URL - hosted publicly for email compatibility
const SECUREMAX_LOGO_URL =
  process.env.EMAIL_LOGO_URL ||
  (process.env.NEXT_PUBLIC_CAREERS_URL
    ? `${process.env.NEXT_PUBLIC_CAREERS_URL.replace(/\/$/, "")}/brand/securemax-logo.png`
    : "https://securemaxtech.com/wp-content/uploads/2024/04/logo.png");

/**
 * Professional email wrapper with SecureMax branding
 *
 * @param content - HTML content to wrap
 * @param title - Email title for <title> tag
 * @param options - Customization options
 */
export function getEmailWrapper(
  content: string,
  title: string,
  options: EmailWrapperOptions = {}
): string {
  const {
    portalType = "hr",
    companyName = "SecureMax",
    footerText,
  } = options;

  const portalLabel = portalType === "hr" ? "Talent Acquisition" : "Candidate Portal";
  const footer = footerText || `This email was sent by ${companyName} ${portalLabel}.`;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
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
                    <img src="${SECUREMAX_LOGO_URL}" alt="${companyName}" width="140" height="28" style="height: 28px; width: auto; display: block; border: 0;" />
                  </td>
                  <td style="text-align: right; color: #5c5c66; font-size: 14px; vertical-align: middle;">
                    ${portalLabel}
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
          ${footer}<br>
          &copy; ${new Date().getFullYear()} ${companyName}. All rights reserved.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
`;
}

// ============================================
// Send Email
// ============================================

/**
 * Send an email via SMTP
 *
 * @param options - Email options
 * @throws Error if email fails to send
 */
export async function sendEmail(options: SendEmailOptions): Promise<void> {
  const transport = createEmailTransporter();
  const config = getEmailConfig();

  await transport.sendMail({
    from: options.from || config.from,
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text || options.html.replace(/<[^>]*>/g, ""),
  });

  if (process.env.NODE_ENV !== "production") {
    console.log(`[Email] Sent to ${options.to}: ${options.subject}`);
  }
}

/**
 * Test email configuration
 */
export async function testEmailConnection(): Promise<boolean> {
  try {
    const transport = createEmailTransporter();
    await transport.verify();
    console.log("[Email] SMTP connection verified successfully");
    return true;
  } catch (error) {
    console.error("[Email] SMTP connection failed:", error);
    return false;
  }
}

// ============================================
// Email Template Helpers
// ============================================

/**
 * Create an action box for emails (neutral brand theme by default)
 */
export function createActionBox(
  title: string,
  message: string,
  buttonText: string,
  buttonUrl: string,
  theme: "brand" | "red" | "green" = "brand"
): string {
  const themes = {
    brand: { bg: "#f4f4f6", border: "#e2e2e6", title: "#0b0b0f", text: "#3a3a42", button: "#0b0b0f" },
    red: { bg: "#fef2f2", border: "#fecaca", title: "#991b1b", text: "#7f1d1d", button: "#e31b23" },
    green: { bg: "#ecfdf5", border: "#a7f3d0", title: "#065f46", text: "#047857", button: "#059669" },
  };
  const t = themes[theme];

  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: ${t.bg}; border: 1px solid ${t.border}; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <p style="margin: 0 0 16px 0; color: ${t.title}; font-size: 14px; font-weight: 600;">
            ${title}
          </p>
          <p style="margin: 0 0 20px 0; color: ${t.text}; font-size: 14px; line-height: 1.6;">
            ${message}
          </p>
          <a href="${buttonUrl}" style="display: inline-block; background-color: ${t.button}; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 500; font-size: 14px;">
            ${buttonText}
          </a>
        </td>
      </tr>
    </table>
  `;
}

/**
 * Create an info box with alternative link
 */
export function createAlternativeLinkBox(url: string): string {
  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f4f4f6; border: 1px solid #e2e2e6; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 16px;">
          <p style="margin: 0 0 8px 0; color: #5c5c66; font-size: 13px;">
            <strong style="color: #0b0b0f;">Can't click the button?</strong> Copy and paste this link into your browser:
          </p>
          <p style="margin: 0; color: #c8161d; font-size: 13px; word-break: break-all;">
            ${url}
          </p>
        </td>
      </tr>
    </table>
  `;
}

/**
 * Create a warning/notice box
 */
export function createNoticeBox(
  message: string,
  type: "warning" | "info" | "error" = "warning"
): string {
  const themes = {
    warning: { bg: "#fffbeb", border: "#f59e0b", color: "#92400e" },
    info: { bg: "#f0f9ff", border: "#3b82f6", color: "#1e40af" },
    error: { bg: "#fef2f2", border: "#dc2626", color: "#991b1b" },
  };
  const t = themes[type];

  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: ${t.bg}; border-left: 3px solid ${t.border}; margin: 24px 0;">
      <tr>
        <td style="padding: 12px 16px;">
          <p style="margin: 0; color: ${t.color}; font-size: 13px;">
            ${message}
          </p>
        </td>
      </tr>
    </table>
  `;
}

/**
 * Create a signature block
 */
export function createSignature(name: string = "The SecureMax Team", subtitle: string = "Talent Acquisition"): string {
  return `
    <p style="margin: 24px 0 0 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      Best regards,<br>
      <strong style="color: #0b0b0f;">${name}</strong><br>
      <span style="color: #5c5c66; font-size: 13px;">${subtitle}</span>
    </p>
  `;
}
