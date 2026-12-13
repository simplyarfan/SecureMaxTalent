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
import { emailButton, emailLinkFallback, emailNotice, emailSignature, emailToText, renderEmail } from "./layout";

export * from "./layout";

// ============================================
// Types
// ============================================

export interface SendEmailAttachment {
  name: string;
  contentType: string;
  /** Base64 encoded */
  contentBytes: string;
}

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  /** Shown as the sender's name, keeping the system address (e.g. "Omar Saleh, SecureMax") */
  fromName?: string;
  /** Where replies go, e.g. the recruiter who sent it */
  replyTo?: string;
  cc?: string[];
  bcc?: string[];
  attachments?: SendEmailAttachment[];
}

/** The bare address from a "Name <address>" or plain address value */
function addressOf(from: string): string {
  const match = from.match(/<([^>]+)>/);
  return (match?.[1] ?? from).trim();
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
  /** The grey preview line inbox lists show after the subject */
  preheader?: string;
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

/**
 * Wraps content in the standard SecureMax email frame (see ./layout).
 *
 * @param content - HTML content to wrap
 * @param title - Email title for <title> tag
 * @param options - Customization options
 */
export function getEmailWrapper(content: string, title: string, options: EmailWrapperOptions = {}): string {
  return renderEmail(content, {
    title,
    preheader: options.preheader,
    audience: options.portalType === "candidate" ? "candidate" : "team",
    companyName: options.companyName,
    footerNote: options.footerText,
  });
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

  const from = options.from
    || (options.fromName ? { name: options.fromName, address: addressOf(config.from ?? config.user) } : config.from);

  await transport.sendMail({
    from,
    to: options.to,
    cc: options.cc?.length ? options.cc : undefined,
    bcc: options.bcc?.length ? options.bcc : undefined,
    replyTo: options.replyTo,
    subject: options.subject,
    html: options.html,
    text: options.text || emailToText(options.html),
    attachments: options.attachments?.map((a) => ({
      filename: a.name,
      contentType: a.contentType,
      content: a.contentBytes,
      encoding: "base64",
    })),
  });

}

/**
 * Test email configuration
 */
export async function testEmailConnection(): Promise<boolean> {
  try {
    const transport = createEmailTransporter();
    await transport.verify();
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
 * A short message with a button, on a soft panel.
 */
export function createActionBox(
  title: string,
  message: string,
  buttonText: string,
  buttonUrl: string,
  theme: "brand" | "red" | "green" = "brand"
): string {
  const tone = theme === "red" ? "error" : theme === "green" ? "success" : "neutral";
  return `${emailNotice(`<strong style="color: inherit;">${title}</strong><br>${message}`, tone)}${emailButton(buttonText, buttonUrl)}`;
}

/** The plain link under a button, for clients that won't open it. */
export function createAlternativeLinkBox(url: string): string {
  return emailLinkFallback(url);
}

/** A warning or info note. */
export function createNoticeBox(message: string, type: "warning" | "info" | "error" = "warning"): string {
  return emailNotice(message, type);
}

/** "Best regards" sign-off. */
export function createSignature(name: string = "The SecureMax Team", subtitle: string = "Talent Acquisition"): string {
  return emailSignature(name, subtitle);
}
