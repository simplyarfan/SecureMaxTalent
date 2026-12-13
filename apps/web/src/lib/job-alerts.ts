// Job alerts: when a job goes live on the careers site, tell candidates whose saved search matches.

import {
  EMAIL_COLORS,
  EMAIL_FONT,
  emailButton,
  emailHeading,
  emailText,
  getEmailWrapper,
  sendEmail as sendSystemEmail,
} from "@apex-talent/utils/email";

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
  description?: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string;
  requiredSkills?: string[];
}

const SUMMARY_MAX_CHARS = 220;
const SKILLS_SHOWN = 5;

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

function formatPay(job: AlertEmailJob): string | null {
  const fmt = (n: number) => n.toLocaleString("en-US");
  const cur = job.salaryCurrency || "SAR";
  if (job.salaryMin && job.salaryMax) return `${cur} ${fmt(job.salaryMin)} – ${fmt(job.salaryMax)}`;
  if (job.salaryMin) return `From ${cur} ${fmt(job.salaryMin)}`;
  if (job.salaryMax) return `Up to ${cur} ${fmt(job.salaryMax)}`;
  return null;
}

/** First paragraph of the job description, cut at a word boundary. */
export function jobSummary(description: string | undefined): string {
  const first = (description ?? "").trim().split(/\n\s*\n/)[0]?.replace(/\s+/g, " ").trim() ?? "";
  if (first.length <= SUMMARY_MAX_CHARS) return first;
  const cut = first.slice(0, SUMMARY_MAX_CHARS);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

const { ink: INK, muted: MUTED, line: LINE, surface: SURFACE } = EMAIL_COLORS;

function factCell(label: string, value: string): string {
  return `<td valign="top" width="50%" style="padding: 14px 0; font-family: ${EMAIL_FONT};">
      <p style="margin: 0; font-size: 12px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: ${MUTED};">${label}</p>
      <p style="margin: 4px 0 0; font-size: 15px; font-weight: 500; color: ${INK};">${value}</p>
    </td>`;
}

/** The email a candidate gets when a new job matches one of their saved alerts. */
export function renderJobAlertEmail(job: AlertEmailJob, candidateName: string): string {
  const base = careersUrl();
  const jobUrl = `${base}/jobs/${encodeURIComponent(job.id)}`;
  const firstName = candidateName.trim().split(/\s+/)[0] || "there";
  const pay = formatPay(job);
  const summary = jobSummary(job.description);
  const skills = (job.requiredSkills ?? []).slice(0, SKILLS_SHOWN);

  const facts: [string, string][] = [
    ["Team", escapeHtml(job.department || "General")],
    ["Location", escapeHtml(job.location)],
    ["Type", escapeHtml(EMPLOYMENT_LABELS[job.employmentType] ?? job.employmentType)],
    ["Pay", pay ? escapeHtml(pay) : "Shared at interview"],
  ];
  const factRows = [facts.slice(0, 2), facts.slice(2, 4)]
    .map((pair, i) => `<tr><td colspan="2" style="${i === 0 ? "" : `border-top: 1px solid ${LINE};`} font-size: 0; line-height: 0;"></td></tr><tr>${pair.map(([l, v]) => factCell(l, v)).join("")}</tr>`)
    .join("");

  const skillPills = skills.length
    ? `<p style="margin: 0 0 20px; line-height: 2.2; font-family: ${EMAIL_FONT};">${skills
        .map(
          (s) =>
            `<span style="display: inline-block; margin: 0 6px 0 0; padding: 3px 12px; border-radius: 999px; background: ${SURFACE}; border: 1px solid ${LINE}; font-size: 13px; color: ${INK};">${escapeHtml(s)}</span>`
        )
        .join("")}</p>`
    : "";

  const content = `
    <p style="margin: 0 0 12px; font-family: ${EMAIL_FONT}; font-size: 12px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: ${EMAIL_COLORS.brandDark};">New role for you</p>
    ${emailHeading(escapeHtml(job.title))}
    ${emailText(`Hi ${escapeHtml(firstName)}, a new role at ${escapeHtml(job.companyName)} matches a job alert you saved.`)}
    ${summary ? emailText(escapeHtml(summary)) : ""}
    ${skillPills}
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 0 0 24px; border-top: 1px solid ${LINE}; border-bottom: 1px solid ${LINE};">${factRows}</table>
    ${emailButton("View the role and apply", jobUrl)}
    ${emailText(`You get these emails because you saved a job alert. <a href="${base}/portal/jobs" style="color: ${INK}; text-decoration: underline;">Change or turn off your alerts</a>.`, { small: true, last: true })}
  `;
  return getEmailWrapper(content, escapeHtml(jobAlertSubject(job)), {
    portalType: "candidate",
    companyName: escapeHtml(job.companyName),
    preheader: summary ? escapeHtml(summary) : `${escapeHtml(job.title)} in ${escapeHtml(job.location)}`,
    footerText: "You're receiving this because you saved a job alert.",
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
      description: true,
      salaryMin: true,
      salaryMax: true,
      salaryCurrency: true,
      requiredSkills: true,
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
