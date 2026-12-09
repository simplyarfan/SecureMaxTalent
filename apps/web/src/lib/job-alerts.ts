// Job alerts: when a job goes live on the careers site, tell candidates whose saved search matches.

import type { EmploymentType } from "@prisma/client";

import prisma from "@/lib/db";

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

const norm = (v: string) => v.trim().toLowerCase();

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
    select: { id: true, title: true, department: true, location: true, employmentType: true, status: true, visibility: true },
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
  return toNotify.length;
}
