/**
 * Emails from the careers site and candidate portal.
 *
 * Every email is built from the shared SecureMax email kit
 * (@apex-talent/utils/email), so they all look the same.
 */

import {
  sendEmail as sharedSendEmail,
  getEmailWrapper,
  emailButton,
  emailCode,
  emailHeading,
  emailLinkFallback,
  emailList,
  emailNotice,
  emailSignature,
  emailSteps,
  emailSubheading,
  emailText,
  escapeHtml,
  type SendEmailOptions,
} from "@apex-talent/utils/email";

// Re-export core functions
export { testEmailConnection } from "@apex-talent/utils/email";

// Re-export sendEmail
export async function sendEmail(options: SendEmailOptions): Promise<void> {
  await sharedSendEmail(options);
}

function careersUrl(): string {
  return process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";
}

/**
 * Send email verification email (Candidate Portal)
 * @throws Error if email fails to send
 */
export async function sendVerificationEmail(email: string, name: string, verificationToken: string): Promise<void> {
  const verificationUrl = `${careersUrl()}/portal/verify-email?token=${verificationToken}`;

  const content = `
    ${emailHeading("Confirm your email")}
    ${emailText(`Hi ${escapeHtml(name)},`)}
    ${emailText("Welcome to SecureMax Careers. Confirm this is your email address to finish setting up your account.")}
    ${emailButton("Confirm email address", verificationUrl)}
    ${emailSubheading("What happens next")}
    ${emailSteps([
      { title: "Confirm your email", text: "Use the button above." },
      { title: "Add your CV", text: "Save it once in My profile and it's sent with every application." },
      { title: "Apply in one click", text: "Browse open roles and apply straight from your portal." },
    ])}
    ${emailText("This link works for 24 hours. If you didn't create an account, you can ignore this email.", { small: true })}
    ${emailLinkFallback(verificationUrl)}
    ${emailSignature()}
  `;

  await sendEmail({
    to: email,
    subject: "Confirm your email for SecureMax Careers",
    html: getEmailWrapper(content, "Confirm your email", { portalType: "candidate", preheader: "One click to finish setting up your account." }),
  });
}

/**
 * Send password reset email (Candidate Portal)
 * @throws Error if email fails to send
 */
export async function sendPasswordResetEmail(email: string, name: string, resetToken: string): Promise<void> {
  const resetUrl = `${careersUrl()}/portal/reset-password?token=${resetToken}`;

  const content = `
    ${emailHeading("Reset your password")}
    ${emailText(`Hi ${escapeHtml(name)},`)}
    ${emailText("We received a request to reset the password for your SecureMax Careers account. Choose a new one below.")}
    ${emailButton("Choose a new password", resetUrl)}
    ${emailNotice("This link works for 1 hour. If you didn't ask for it, you can ignore this email and your password stays the same.", "warning")}
    ${emailLinkFallback(resetUrl)}
    ${emailSignature()}
  `;

  await sendEmail({
    to: email,
    subject: "Reset your SecureMax Careers password",
    html: getEmailWrapper(content, "Reset your password", { portalType: "candidate", preheader: "This link works for 1 hour." }),
  });
}

/**
 * Send password reset confirmation email (Candidate Portal)
 * @throws Error if email fails to send
 */
export async function sendPasswordResetConfirmationEmail(email: string, name: string): Promise<void> {
  const now = new Date();
  const when = `${now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Riyadh" })} at ${now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Riyadh" })} (Riyadh time)`;

  const content = `
    ${emailHeading("Your password was changed")}
    ${emailText(`Hi ${escapeHtml(name)},`)}
    ${emailText(`The password for your SecureMax Careers account was changed on ${when}. Any other devices signed in to your account have been signed out.`)}
    ${emailNotice(`<strong style="color: inherit;">Wasn't you?</strong> Reset your password straight away and reply to this email so we can help secure your account.`, "error")}
    ${emailButton("Reset password", `${careersUrl()}/portal/forgot-password`, { variant: "secondary" })}
    ${emailSignature()}
  `;

  await sendEmail({
    to: email,
    subject: "Your SecureMax Careers password was changed",
    html: getEmailWrapper(content, "Your password was changed", { portalType: "candidate", preheader: "If this wasn't you, reset your password now." }),
  });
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
  const appUrl = careersUrl();
  const name = escapeHtml(params.name);
  const jobTitle = escapeHtml(params.jobTitle);
  const companyName = escapeHtml(params.companyName);

  const tracking = params.hasPortalAccount
    ? `${emailText("You can follow every step of your application in your candidate portal.")}${emailButton("Track my application", `${appUrl}/portal`)}`
    : emailNotice(
        `Want to follow your application online? <a href="${appUrl}/portal/login" style="color: inherit; font-weight: 600;">Sign in with this email address</a>. We'll send you a code, no password needed.`,
        "info"
      );

  const content = `
    ${emailHeading("We received your application")}
    ${emailText(`Hi ${name},`)}
    ${emailText(`Thank you for applying for the <strong style="color: #0b0b0f;">${jobTitle}</strong> role at ${companyName}. Your application is now with our talent team.`)}
    ${emailSubheading("What happens next")}
    ${emailSteps([
      { title: "Review", text: "We read every application, usually within 2 to 5 working days." },
      { title: "First conversation", text: "If your experience fits, a recruiter will reach out to set up a call." },
      { title: "Interviews", text: "Meet the team and find out more about the role." },
    ])}
    ${tracking}
    ${emailSignature()}
  `;

  await sendEmail({
    to: params.email,
    subject: `We received your application for ${params.jobTitle}`,
    html: getEmailWrapper(content, `Application received: ${jobTitle}`, {
      portalType: "candidate",
      companyName: params.companyName,
      preheader: `Thanks for applying for ${jobTitle}. Here's what happens next.`,
    }),
  });
}

/**
 * Sign-in code for the careers site. Works for new and returning candidates alike.
 * @throws Error if email fails to send
 */
export async function sendLoginCodeEmail(email: string, code: string, validForMinutes: number): Promise<void> {
  const digits = escapeHtml(code);

  const content = `
    ${emailHeading("Your sign-in code")}
    ${emailText(`Enter this code on the SecureMax Careers sign-in page. It works for ${validForMinutes} minutes.`)}
    ${emailCode(digits)}
    ${emailText("If you didn't try to sign in, you can ignore this email. Nobody can get into your account without this code.", { small: true, last: true })}
  `;

  await sendEmail({
    to: email,
    subject: `${code} is your SecureMax Careers code`,
    html: getEmailWrapper(content, `${digits} is your SecureMax Careers code`, {
      portalType: "candidate",
      preheader: `Your code works for ${validForMinutes} minutes.`,
    }),
  });
}
