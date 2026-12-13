/**
 * Account emails from the Talent app (sign-up, password, invitations).
 *
 * Every email is built from the shared SecureMax email kit
 * (@apex-talent/utils/email), so they all look the same.
 */

import {
  sendEmail as sharedSendEmail,
  getEmailWrapper,
  emailButton,
  emailDetails,
  emailHeading,
  emailLinkFallback,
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

export async function sendEmail(options: SendEmailOptions): Promise<void> {
  await sharedSendEmail(options);
}

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
}

/**
 * Send email verification email (HR Portal)
 * @throws Error if email fails to send
 */
export async function sendVerificationEmail(email: string, name: string, verificationToken: string): Promise<void> {
  const verificationUrl = `${appUrl()}/verify-email?token=${verificationToken}`;

  const content = `
    ${emailHeading("Confirm your email")}
    ${emailText(`Hi ${escapeHtml(name)},`)}
    ${emailText("Confirm this is your email address to finish setting up your SecureMax Talent account.")}
    ${emailButton("Confirm email address", verificationUrl)}
    ${emailText("This link works for 24 hours. If you didn't create an account, you can ignore this email.", { small: true })}
    ${emailLinkFallback(verificationUrl)}
    ${emailSignature("The SecureMax Talent Team", "")}
  `;

  await sendEmail({
    to: email,
    subject: "Confirm your email for SecureMax Talent",
    html: getEmailWrapper(content, "Confirm your email", { portalType: "hr", preheader: "One click to finish setting up your account." }),
  });
}

/**
 * Send password reset email (HR Portal)
 * @throws Error if email fails to send
 */
export async function sendPasswordResetEmail(email: string, name: string, resetToken: string): Promise<void> {
  const resetUrl = `${appUrl()}/reset-password?token=${resetToken}`;

  const content = `
    ${emailHeading("Reset your password")}
    ${emailText(`Hi ${escapeHtml(name)},`)}
    ${emailText("We received a request to reset the password for your SecureMax Talent account. Choose a new one below.")}
    ${emailButton("Choose a new password", resetUrl)}
    ${emailNotice("This link works for 1 hour. If you didn't ask for it, you can ignore this email and your password stays the same.", "warning")}
    ${emailLinkFallback(resetUrl)}
    ${emailSignature("The SecureMax Talent Team", "")}
  `;

  await sendEmail({
    to: email,
    subject: "Reset your SecureMax Talent password",
    html: getEmailWrapper(content, "Reset your password", { portalType: "hr", preheader: "This link works for 1 hour." }),
  });
}

/**
 * Send welcome email after verification (HR Portal)
 * @throws Error if email fails to send
 */
export async function sendWelcomeEmail(email: string, name: string): Promise<void> {
  const loginUrl = `${appUrl()}/login`;

  const content = `
    ${emailHeading("Welcome to SecureMax Talent")}
    ${emailText(`Hi ${escapeHtml(name)},`)}
    ${emailText("Your email is confirmed and your account is ready. Here's where to start.")}
    ${emailButton("Open SecureMax Talent", loginUrl)}
    ${emailSubheading("What you can do")}
    ${emailSteps([
      { title: "Post jobs", text: "Write a role, get it approved and publish it to the careers site." },
      { title: "Review candidates", text: "Move applicants through your pipeline in one place." },
      { title: "Schedule interviews", text: "Pick times that work with everyone's calendar." },
      { title: "Plan your day", text: "See interviews, tasks and suggested next steps on Home." },
    ])}
    ${emailText('Questions? Write to <a href="mailto:support@securemaxtech.com" style="color: inherit;">support@securemaxtech.com</a>.', { small: true })}
    ${emailSignature("The SecureMax Talent Team", "")}
  `;

  await sendEmail({
    to: email,
    subject: "Welcome to SecureMax Talent",
    html: getEmailWrapper(content, "Welcome to SecureMax Talent", { portalType: "hr", preheader: "Your account is ready." }),
  });
}

/**
 * Send team invitation email with temporary password
 * @throws Error if email fails to send
 */
export async function sendTeamInvitationEmail(email: string, name: string, tempPassword: string, companyName: string): Promise<void> {
  const loginUrl = `${appUrl()}/login`;
  const company = escapeHtml(companyName);

  const content = `
    ${emailHeading("You're invited to SecureMax Talent")}
    ${emailText(`Hi ${escapeHtml(name)},`)}
    ${emailText(`You've been invited to join the <strong style="color: #0b0b0f;">${company}</strong> hiring team. Sign in with these details:`)}
    ${emailDetails([
      ["Email", escapeHtml(email)],
      ["Temporary password", `<span style="font-variant-numeric: tabular-nums; letter-spacing: 0.04em;">${escapeHtml(tempPassword)}</span>`],
    ])}
    ${emailButton("Sign in", loginUrl)}
    ${emailNotice("You'll be asked to choose your own password after you sign in. Please don't forward this email.", "warning")}
    ${emailLinkFallback(loginUrl)}
    ${emailSignature("The SecureMax Talent Team", "")}
  `;

  await sendEmail({
    to: email,
    subject: `You're invited to join ${companyName} on SecureMax Talent`,
    html: getEmailWrapper(content, "You're invited to SecureMax Talent", { portalType: "hr", preheader: "Your account is ready. Sign in to get started." }),
  });
}

/**
 * Send admin notification when a new user registers (requires role assignment)
 * This notifies admins so they can assign an appropriate role to the new user
 * @throws Error if email fails to send
 */
export async function sendNewUserRegistrationNotification(
  adminEmails: string[],
  newUserName: string,
  newUserEmail: string,
  registrationDate: Date = new Date()
): Promise<void> {
  const adminUrl = `${appUrl()}/dashboard/admin`;
  const when = registrationDate.toLocaleString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Riyadh",
  });

  const content = `
    ${emailHeading("A new teammate is waiting for access")}
    ${emailText("Someone signed up to SecureMax Talent and needs a role before they can use it.")}
    ${emailDetails(
      [
        ["Name", escapeHtml(newUserName)],
        ["Email", escapeHtml(newUserEmail)],
        ["Signed up", `${when} (Riyadh)`],
      ],
      { badge: { label: "Waiting for a role", tone: "warning" } }
    )}
    ${emailText("Choose Recruiter, Hiring manager or Admin. They'll get in as soon as you do.")}
    ${emailButton("Assign a role", adminUrl)}
    ${emailSignature("SecureMax Talent", "")}
  `;

  const html = getEmailWrapper(content, "A new teammate is waiting for access", {
    portalType: "hr",
    preheader: `${escapeHtml(newUserName)} needs a role to get started.`,
  });

  for (const adminEmail of adminEmails) {
    await sendEmail({
      to: adminEmail,
      subject: `New sign-up waiting for a role: ${newUserName}`,
      html,
    });
  }
}
