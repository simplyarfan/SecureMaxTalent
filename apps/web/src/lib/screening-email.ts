import prisma from "@/lib/db";
import { isSelfApplied } from "@/lib/application-source";
import { generateGeneralEmail } from "@/lib/email-templates";
import { sendEmail } from "@/lib/microsoft-graph";
import type { AuthUser } from "@/lib/auth";

const LOGO_PATH = "/brand/securemax-logo.png";
const COMPANY_FALLBACK = "SecureMax";

export type ScreeningEmailResult = "sent" | "added-by-team" | "no-mailbox" | "already-sent" | "failed";

/**
 * Tells a candidate their application is being reviewed, when they move from New to Screening.
 * Only for people who applied themselves on the careers site: someone the team added never
 * applied, so they get nothing. It goes from the mover's own Outlook, so it lands in that
 * mailbox's thread and replies show up on the applicant page.
 */
export async function sendScreeningEmail(applicationId: string, user: AuthUser, origin: string): Promise<ScreeningEmailResult> {
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    select: {
      source: true,
      candidateId: true,
      candidate: { select: { fullName: true, email: true } },
      guestApplicant: { select: { fullName: true, email: true } },
      job: { select: { title: true, companyId: true, company: { select: { name: true } } } },
    },
  });
  if (!app || app.job.companyId !== user.companyId) return "failed";
  if (!isSelfApplied(app.source)) return "added-by-team";
  if (!user.microsoftConnected) return "no-mailbox";

  const person = app.candidate ?? app.guestApplicant;
  if (!person?.email) return "failed";

  const subject = `Your application for ${app.job.title} is being reviewed`;
  // Once per application, even if it is moved again later
  const earlier = await prisma.emailLog.findFirst({ where: { applicationId, subject }, select: { id: true } });
  if (earlier) return "already-sent";

  const html = generateGeneralEmail({
    candidateName: person.fullName,
    candidateEmail: person.email,
    jobTitle: app.job.title,
    companyName: app.job.company.name || COMPANY_FALLBACK,
    companyLogoUrl: `${origin}${LOGO_PATH}`,
    senderName: user.fullName,
    senderTitle: "Talent Acquisition",
    subject,
    messageBody: `Thank you for applying for the ${app.job.title} role. Our team is now reviewing your application, and we'll be in touch with the next steps soon.\n\nYou can follow your application in your candidate portal at any time.`,
  });

  const result = await sendEmail(user.id, { to: person.email, subject, htmlBody: html });
  if (!result.success) {
    console.error("Screening email failed:", result.error);
    return "failed";
  }

  const log = await prisma.emailLog.create({
    data: {
      sentById: user.id,
      senderEmail: user.email,
      candidateId: app.candidateId,
      applicationId,
      templateType: "GENERAL",
      subject,
      body: html,
      recipientEmail: person.email,
      microsoftMessageId: result.messageId || null,
    },
  });
  await prisma.activity.create({
    data: {
      applicationId,
      userId: user.id,
      action: "EMAIL_SENT",
      entityType: "APPLICATION",
      entityId: applicationId,
      metadata: { emailLogId: log.id, subject, automatic: true, recipientEmail: person.email },
    },
  });
  return "sent";
}
