/**
 * Server-side cache warmer
 *
 * After the first API request (usually dashboard), this warms the
 * memory cache for all common endpoints in the background.
 * Runs on the server - no browser connection limits apply.
 */

import prisma from "./db";
import { cacheAside, CACHE_TTL } from "./redis";

// Track if warming is already in progress for a company
const warmingInProgress = new Set<string>();

/**
 * Warm all common caches for a company in the background.
 * Call this after the dashboard response is sent.
 * Non-blocking, fire-and-forget.
 */
export function warmCompanyCaches(companyId: string, userId: string) {
  if (warmingInProgress.has(companyId)) return;
  warmingInProgress.add(companyId);

  // Run in background - don't await
  Promise.all([
    warmJobsCache(companyId),
    warmCandidatesCache(companyId),
    warmNotificationsCache(companyId, userId),
    warmTasksCache(companyId, userId),
    warmTeamMembersCache(companyId),
  ])
    .catch((err) => console.error("Cache warming error:", err))
    .finally(() => {
      warmingInProgress.delete(companyId);
    });
}

async function warmJobsCache(companyId: string) {
  const cacheKey = `jobs:${companyId}:list`;
  await cacheAside(
    cacheKey,
    async () => {
      const [totalCount, jobsList] = await Promise.all([
        prisma.job.count({ where: { companyId } }),
        prisma.job.findMany({
          where: { companyId },
          select: {
            id: true,
            title: true,
            description: true,
            location: true,
            employmentType: true,
            salaryMin: true,
            salaryMax: true,
            salaryCurrency: true,
            requirements: true,
            benefits: true,
            department: true,
            status: true,
            visibility: true,
            createdAt: true,
            publishedAt: true,
            createdBy: {
              select: { id: true, fullName: true, avatarUrl: true },
            },
            _count: { select: { applications: true } },
          },
          orderBy: { createdAt: "desc" },
        }),
      ]);
      return { total: totalCount, jobs: jobsList };
    },
    CACHE_TTL.MEDIUM
  );
}

async function warmCandidatesCache(companyId: string) {
  const cacheKey = `candidates:${companyId}:1:20:desc:::::true`;
  await cacheAside(
    cacheKey,
    async () => {
      const [count, candidates] = await Promise.all([
        prisma.candidate.count({ where: { companyId } }),
        prisma.candidate.findMany({
          where: { companyId },
          select: {
            id: true,
            email: true,
            fullName: true,
            phone: true,
            location: true,
            resumeUrl: true,
            linkedinUrl: true,
            portfolioUrl: true,
            skills: true,
            experienceYears: true,
            currentTitle: true,
            currentCompany: true,
            source: true,
            createdAt: true,
            updatedAt: true,
            accountId: true,
            applications: {
              select: {
                id: true,
                status: true,
                matchScore: true,
                createdAt: true,
                job: { select: { id: true, title: true, department: true } },
              },
            },
            addedBy: { select: { id: true, fullName: true, role: true } },
            _count: { select: { applications: true, attachments: true } },
          },
          orderBy: { createdAt: "desc" },
          skip: 0,
          take: 20,
        }),
      ]);
      return { data: candidates, pagination: { page: 1, limit: 20, total: count, totalPages: Math.ceil(count / 20), hasNext: count > 20, hasPrev: false } };
    },
    CACHE_TTL.MEDIUM
  );
}

async function warmNotificationsCache(companyId: string, userId: string) {
  const cacheKey = `notifications:${userId}`;
  await cacheAside(
    cacheKey,
    async () => {
      const [notifications, unreadCount] = await Promise.all([
        prisma.notification.findMany({
          where: { userId },
          orderBy: { createdAt: "desc" },
          take: 20,
        }),
        prisma.notification.count({
          where: { userId, read: false },
        }),
      ]);
      return { notifications, unreadCount };
    },
    CACHE_TTL.SHORT
  );
}

async function warmTasksCache(companyId: string, userId: string) {
  const cacheKey = `tasks:${companyId}:${userId}:default::`;
  await cacheAside(
    cacheKey,
    async () => {
      return prisma.task.findMany({
        where: {
          companyId,
          OR: [{ createdById: userId }, { assigneeId: userId }],
        },
        include: {
          assignee: { select: { id: true, fullName: true, avatarUrl: true } },
          createdBy: { select: { id: true, fullName: true, avatarUrl: true } },
        },
        orderBy: [
          { flagged: "desc" },
          { status: "asc" },
          { dueDate: "asc" },
          { createdAt: "desc" },
        ],
      });
    },
    CACHE_TTL.MEDIUM
  );
}

async function warmTeamMembersCache(companyId: string) {
  const cacheKey = `team-members:${companyId}`;
  await cacheAside(
    cacheKey,
    async () => {
      return prisma.user.findMany({
        where: {
          companyId,
          isActive: true,
          role: { in: ["ADMIN", "RECRUITER", "HIRING_MANAGER"] },
        },
        orderBy: { fullName: "asc" },
        select: { id: true, fullName: true, role: true, avatarUrl: true },
      });
    },
    CACHE_TTL.MEDIUM
  );
}
