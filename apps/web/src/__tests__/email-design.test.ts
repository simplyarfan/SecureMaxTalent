// @vitest-environment node
/**
 * Every email the Talent app sends uses the shared SecureMax email design.
 * Set EMAIL_PREVIEW_DIR to also write each rendered email to that folder.
 */
import { mkdirSync, writeFileSync } from "fs";
import { join } from "path";
import { describe, it, expect, vi, beforeEach } from "vitest";

const { sent } = vi.hoisted(() => ({ sent: [] as { to: string; subject: string; html: string }[] }));
vi.mock("@apex-talent/utils/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@apex-talent/utils/email")>()),
  sendEmail: vi.fn(async (o: { to: string; subject: string; html: string }) => {
    sent.push(o);
  }),
}));
vi.mock("@/lib/db", () => ({ default: {} }));
vi.mock("@/lib/microsoft-graph", () => ({ sendEmail: vi.fn() }));

import {
  sendPasswordResetEmail,
  sendNewUserRegistrationNotification,
  sendTeamInvitationEmail,
  sendVerificationEmail,
  sendWelcomeEmail,
} from "@/lib/smtp-email";
import {
  generateApplicationUpdateEmail,
  generateGeneralEmail,
  generateInitialAcknowledgementEmail,
  generateInterviewCancelledEmail,
  generateInterviewConfirmedEmail,
  generateInterviewRescheduledEmail,
  generatePlainLetterEmail,
  defaultRejectionLetter,
} from "@/lib/email-templates";
import { offerSubject, renderOfferEmail } from "@/lib/offer-email";
import { jobAlertSubject, renderJobAlertEmail } from "@/lib/job-alerts";

const candidate = { candidateName: "Majed Al-Shehri", candidateEmail: "majed@example.com", jobTitle: "Data Analyst", companyName: "SecureMax" };
const interview = {
  ...candidate,
  interviewDate: "Tuesday, 15 December 2026",
  interviewTime: "10:30 AM (Riyadh)",
  interviewDuration: "45 minutes",
  interviewType: "Video call (Microsoft Teams)",
  interviewerName: "Noura Al-Harbi",
  meetingUrl: "https://teams.microsoft.com/l/meetup-join/example",
  senderName: "Noura Al-Harbi",
  calendarLinks: {
    google: "https://calendar.google.com/calendar/render?action=TEMPLATE&text=Interview",
    outlook: "https://outlook.office.com/calendar/0/deeplink/compose?subject=Interview",
    outlookPersonal: "https://outlook.live.com/calendar/0/deeplink/compose?subject=Interview",
  },
};

async function renderAll(): Promise<{ name: string; subject: string; html: string }[]> {
  sent.length = 0;
  await sendVerificationEmail("new.recruiter@example.com", "Layla Haddad", "token123");
  await sendPasswordResetEmail("new.recruiter@example.com", "Layla Haddad", "token123");
  await sendWelcomeEmail("new.recruiter@example.com", "Layla Haddad");
  await sendTeamInvitationEmail("new.recruiter@example.com", "Layla Haddad", "invite-token-123", "SecureMax");
  await sendNewUserRegistrationNotification(["admin@example.com"], "Omar Haddad", "omar@example.com", new Date("2026-12-13T08:00:00Z"));
  const account = sent.map((m, i) => ({
    name: ["talent-confirm-email", "talent-reset-password", "talent-welcome", "talent-team-invite", "talent-new-signup"][i],
    subject: m.subject,
    html: m.html,
  }));
  const rejection = defaultRejectionLetter({ candidateName: "Majed Al-Shehri", jobTitle: "Data Analyst", senderName: "Noura Al-Harbi" });
  const alertJob = {
    id: "job-1",
    title: "Senior Data Engineer",
    department: "Data & AI",
    location: "Riyadh, Saudi Arabia",
    employmentType: "FULL_TIME" as const,
    companyName: "SecureMax",
    description: "Build and run the data platforms our clients rely on, from ingestion to reporting.",
    salaryMin: 24000,
    salaryMax: 32000,
    salaryCurrency: "SAR",
    requiredSkills: ["Spark", "Airflow", "Python", "SQL"],
  };
  const offer = {
    candidateName: "Majed Al-Shehri",
    jobTitle: "Data Analyst",
    companyName: "SecureMax",
    senderName: "Noura Al-Harbi",
    salary: "18000",
    currency: "SAR",
    startDate: new Date("2027-01-10"),
    acceptanceDeadline: new Date("2026-12-20"),
    workLocation: "Riyadh office (hybrid)",
    benefitsSummary: "Medical insurance for you and your family\nAnnual flight tickets",
    additionalNotes: null,
  };
  return [
    ...account,
    { name: "interview-confirmed", subject: "Your interview is confirmed", html: generateInterviewConfirmedEmail(interview) },
    {
      name: "interview-rescheduled",
      subject: "Your interview has a new time",
      html: generateInterviewRescheduledEmail({ ...interview, previousDate: "Monday, 14 December 2026", previousTime: "2:00 PM (Riyadh)", reason: "The interviewer had a clash." }),
    },
    { name: "interview-cancelled", subject: "Your interview is cancelled", html: generateInterviewCancelledEmail({ ...interview, reason: "The role has been put on hold." }) },
    { name: "application-acknowledgement", subject: "We received your application", html: generateInitialAcknowledgementEmail(candidate) },
    { name: "application-update", subject: "An update on your application", html: generateApplicationUpdateEmail({ ...candidate, senderName: "Noura Al-Harbi" }) },
    { name: "rejection-letter", subject: rejection.subject, html: generatePlainLetterEmail({ message: rejection.message, companyName: "SecureMax" }) },
    {
      name: "general-message",
      subject: "A quick question about your availability",
      html: generateGeneralEmail({
        ...candidate,
        subject: "A quick question about your availability",
        messageBody: "Thanks again for your application.\n\nCould you let us know your notice period and when you could start?",
        senderName: "Noura Al-Harbi",
      }),
    },
    { name: "offer", subject: offerSubject(offer), html: renderOfferEmail(offer) },
    { name: "job-alert", subject: jobAlertSubject(alertJob), html: renderJobAlertEmail(alertJob, "Majed Al-Shehri") },
  ];
}

describe("Talent emails share one design", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders every email in the shared frame with the shared font", async () => {
    const emails = await renderAll();
    expect(emails).toHaveLength(14);
    for (const email of emails) {
      expect(email.html, email.name).toContain("family=Inter");
      expect(email.html, email.name).toContain("securemaxtech.com");
      // The old frame's raw URL footer and monospace code are gone
      expect(email.html, email.name).not.toContain("Website: <a");
      expect(email.html, email.name).not.toContain("monospace");
    }

    const dir = process.env.EMAIL_PREVIEW_DIR;
    if (dir) {
      mkdirSync(dir, { recursive: true });
      for (const email of emails) writeFileSync(join(dir, `${email.name}.html`), email.html);
      writeFileSync(join(dir, "talent-subjects.json"), JSON.stringify(emails.map(({ name, subject }) => ({ name, subject })), null, 2));
    }
  });
});
