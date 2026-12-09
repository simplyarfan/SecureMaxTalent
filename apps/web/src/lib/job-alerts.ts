// Job alerts: when a job goes live on the careers site, tell candidates whose saved search matches.

import { createActionBox, createSignature, getEmailWrapper, sendEmail as sendSystemEmail } from "@apex-talent/utils/email";

import prisma from "@/lib/db";
import { escapeHtml } from "@/lib/email-templates";

import type { EmploymentType } from "@prisma/client";

export interface AlertCriteria {
  department: string | null;
  location: string | null;
  employmentType: EmploymentType | null;
  keywords: string | null;
}

export interface AlertJob {
  title: string;
  department: string | null;
  location: string;
  employmentType: EmploymentType;
}

export interface AlertEmailJob {
  id: string;
  title: string;
  department: string | null;
  location: string;
  employmentType: EmploymentType;
  companyName: string;
}

const norm = (v: string) => v.trim().toLowerCase();

const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  FULL_TIME: "Full time",
  PART_TIME: "Part time",
  CONTRACT: "Contract",
  INTERNSHIP: "Internship",
  TEMPORARY: "Temporary",
};

function careersUrl(): string {
  return process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";
}

export function jobAlertSubject(job: Pick<AlertEmailJob, "title" | "companyName">): string {
  return `New role at ${job.companyName}: ${job.title}`;
}

/** The email a candidate gets when a new job matches one of their saved alerts. */
export function renderJobAlertEmail(job: AlertEmailJob, candidateName: string): string {
  const base = careersUrl();
  const facts = [job.department, job.location, EMPLOYMENT_LABELS[job.employmentType] ?? job.employmentType]
    .filter((v): v is string => Boolean(v))
    .map(escapeHtml)
    .join(" · ");
  const firstName = candidateName.trim().split(/\s+/)[0] || "there";

  const content = `
    <p style="margin: 0 0 16px; color: #0b0b0f; font-size: 16px;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin: 0 0 8px; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      A new role at ${escapeHtml(job.companyName)} matches one of your job alerts.
    </p>
    ${createActionBox(escapeHtml(job.title), facts, "View the role", `${base}/jobs/${encodeURIComponent(job.id)}`, "brand")}
    <p style="margin: 0; color: #5c5c66; font-size: 13px; line-height: 1.6;">
      You get this because you saved a job alert. You can change or remove your alerts any time on
      <a href="${base}/portal/jobs" style="color: #0b0b0f;">your jobs page</a>.
    </p>
    ${createSignature("The SecureMax Team", escapeHtml(job.companyName))}
  `;
  return getEmailWrapper(content, escapeHtml(jobAlertSubject(job)), {
    portalType: "candidate",
    companyName: escapeHtml(job.companyName),
  });
}

/** Best effort: a failed email never stops the in-app notification. */
async function emailAlertedCandidates(job: AlertEmailJob, accountIds: string[]): Promise<void> {
  const accounts = await prisma.candidateAccount.findMany({
    where: { id: { in: accountIds }, isEmailVerified: true },
    select: { email: true, fullName: true },
  });
  const subject = jobAlertSubject(job);
  for (const account of accounts) {
    try {
      await sendSystemEmail({ to: account.email, subject, html: renderJobAlertEmail(job, account.fullName) });
    } catch (err) {
      console.error("Job alert email failed:", err instanceof Error ? err.message : err);
    }
  }
}

/** Every set field on the alert must match; empty fields match anything. */
export function jobMatchesAlert(job: AlertJob, alert: AlertCriteria): boolean {
  if (alert.department && norm(alert.department) !== norm(job.department ?? "")) return false;
  if (alert.location && !norm(job.location).includes(norm(alert.location))) return false;
  if (alert.employmentType && alert.employmentType !== job.employmentType) return false;
  if (alert.keywords) {
    const haystack = norm(`${job.title} ${job.department ?? ""}`);
    const words = norm(alert.keywords).split(/\s+/).filter(Boolean);
    if (!words.every((w) => haystack.includes(w))) return false;
  }
  return true;
}

/**
 * Notifies matching candidates about a newly public job. Safe to call more than once:
 * candidates already told about this job are skipped.
 */
export async function notifyJobAlerts(jobId: string): Promise<number> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    select: {
      id: true,
      title: true,
      department: true,
      location: true,
      employmentType: true,
      status: true,
      visibility: true,
      company: { select: { name: true } },
    },
  });
  if (!job || job.status !== "ACTIVE" || job.visibility !== "PUBLIC") return 0;

  const alerts = await prisma.jobAlert.findMany({
    select: { candidateAccountId: true, department: true, location: true, employmentType: true, keywords: true },
  });
  const accountIds = [...new Set(alerts.filter((a) => jobMatchesAlert(job, a)).map((a) => a.candidateAccountId))];
  if (accountIds.length === 0) return 0;

  const alreadyTold = await prisma.candidateNotification.findMany({
    where: { candidateAccountId: { in: accountIds }, type: "JOB_PUBLISHED", metadata: { path: ["jobId"], equals: job.id } },
    select: { candidateAccountId: true },
  });
  const told = new Set(alreadyTold.map((n) => n.candidateAccountId));
  const toNotify = accountIds.filter((id) => !told.has(id));
  if (toNotify.length === 0) return 0;

  await prisma.candidateNotification.createMany({
    data: toNotify.map((candidateAccountId) => ({
      candidateAccountId,
      type: "JOB_PUBLISHED" as const,
      title: "New job that matches your alert",
      message: `${job.title} · ${job.location}`,
      actionUrl: `/jobs/${job.id}`,
      metadata: { jobId: job.id },
    })),
  });
  await emailAlertedCandidates({ ...job, companyName: job.company.name }, toNotify);
  return toNotify.length;
}
