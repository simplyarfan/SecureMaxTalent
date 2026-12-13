import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { cacheAside, CACHE_KEYS } from "@/lib/redis";
import { verifyToken } from "@/lib/auth";
import { canApproveJobs } from "@/lib/job-approvals";
import { cookies } from "next/headers";
import { STAGE_CHANGE_ACTION_PREFIX, STAGE_TARGET_DAYS } from "@/lib/stage-targets";

type UserRole = "ADMIN" | "RECRUITER" | "HIRING_MANAGER";

interface FocusItem {
  id: string;
  type: "overdue" | "interview" | "review" | "approval" | "action" | "followup" | "pipeline";
  count: number;
  label: string;
  href: string;
  priority: "high" | "medium" | "low";
  description?: string;
}

interface SuggestedTaskCandidate {
  id: string;
  applicationId: string;
  jobId: string;
  name: string;
  jobTitle: string;
}

interface SuggestedTask {
  id: string;
  type: string;
  title: string;
  description: string;
  href: string;
  priority: "high" | "medium" | "low";
  candidates?: SuggestedTaskCandidate[];
}

// Raw SQL result types (PostgreSQL COUNT returns bigint)
interface StatsRow {
  active_jobs: bigint;
  total_candidates: bigint;
  new_this_week: bigint;
  candidates_last_week: bigint;
  pipeline_new: bigint;
  pipeline_screening: bigint;
  pipeline_interview: bigint;
  pipeline_offer: bigint;
  pipeline_hired: bigint;
  pipeline_rejected: bigint;
  offers_this_week: bigint;
  offers_last_week: bigint;
  hires_this_week: bigint;
  hires_last_week: bigint;
  interviews_today: bigint;
  interviews_this_week: bigint;
  interviews_last_week: bigint;
  overdue_tasks: bigint;
  user_overdue_tasks: bigint;
  pending_approvals: bigint;
  new_apps_to_review: bigint;
  past_target: bigint;
  jobs_no_applicants: bigint;
}

// GET /api/dashboard - Get dashboard stats
export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("auth_token")?.value;
    let userId: string | null = null;
    let userRole: UserRole = "RECRUITER";
    let companyId: string | null = null;

    if (token) {
      try {
        const payload = await verifyToken(token);
        if (payload && payload.userId) {
          userId = payload.userId as string;
          // Use role and companyId directly from JWT - no DB call needed
          userRole = (payload.role as UserRole) || "RECRUITER";
          companyId = (payload.companyId as string) || null;
        }
      } catch {
        // Token invalid, continue with defaults
      }
    }

    // Require companyId from JWT - never fall back to arbitrary company
    if (!companyId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const cacheKey = `${CACHE_KEYS.dashboardStats(companyId)}:${userRole}:${userId || "anon"}`;
    const dashboardData = await cacheAside(
      cacheKey,
      () => fetchDashboardData(companyId, userId, userRole),
      600 // 10 minutes — fewer cache misses, less DB pressure
    );

    return NextResponse.json({
      success: true,
      data: dashboardData,
    });
  } catch (error) {
    console.error("Error fetching dashboard:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch dashboard data" },
      { status: 500 }
    );
  }
}

function getEmptyDashboardData() {
  return {
    metrics: { activeJobs: 0, totalCandidates: 0, newThisWeek: 0 },
    approvals: { offers: 0, jobs: 0 },
    upcomingInterviews: [],
    activities: [],
    tasks: [],
    pipeline: { new: 0, screening: 0, interview: 0, offer: 0, hired: 0, rejected: 0 },
    weeklyPerformance: {
      candidatesAdded: { current: 0, change: 0 },
      interviewsScheduled: { current: 0, change: 0 },
      offersExtended: { current: 0, change: 0 },
      hiresMade: { current: 0, change: 0 },
    },
    todaysFocus: {
      items: [] as FocusItem[],
      overdueTasks: 0,
      interviewsToday: 0,
      pendingReviews: 0,
      pendingApprovals: 0,
    },
    suggestedTasks: [],
  };
}

async function fetchDashboardData(companyId: string, userId: string | null, userRole: UserRole) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);
  // Task due dates are calendar days stored at midnight UTC: a task due today
  // is not overdue until the day is over
  const startOfTodayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

  // The effective userId for task queries (use empty string if no user to avoid null comparison)
  const effectiveUserId = userId || "00000000-0000-0000-0000-000000000000";

  // ============================================================
  // PHASE 1: Single raw SQL query for ALL count-based statistics
  // Replaces ~24 individual Prisma count queries with 1 query
  // ============================================================
  const statsPromise = prisma.$queryRaw<StatsRow[]>`
    SELECT
      -- Job metrics
      (SELECT COUNT(*) FROM jobs WHERE company_id = ${companyId} AND status = 'ACTIVE')::bigint as active_jobs,

      -- Candidate metrics
      (SELECT COUNT(*) FROM candidates WHERE company_id = ${companyId})::bigint as total_candidates,
      (SELECT COUNT(*) FROM candidates WHERE company_id = ${companyId} AND created_at >= ${oneWeekAgo})::bigint as new_this_week,
      (SELECT COUNT(*) FROM candidates WHERE company_id = ${companyId} AND created_at >= ${twoWeeksAgo} AND created_at < ${oneWeekAgo})::bigint as candidates_last_week,

      -- Pipeline counts (applications by status)
      (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND a.status = 'NEW')::bigint as pipeline_new,
      (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND a.status = 'SCREENING')::bigint as pipeline_screening,
      (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND a.status = 'INTERVIEW')::bigint as pipeline_interview,
      (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND a.status = 'OFFER')::bigint as pipeline_offer,
      (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND a.status = 'HIRED')::bigint as pipeline_hired,
      (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND a.status = 'REJECTED')::bigint as pipeline_rejected,

      -- Weekly performance: offers & hires
      (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND a.status = 'OFFER' AND a.updated_at >= ${oneWeekAgo})::bigint as offers_this_week,
      (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND a.status = 'OFFER' AND a.updated_at >= ${twoWeeksAgo} AND a.updated_at < ${oneWeekAgo})::bigint as offers_last_week,
      (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND a.status = 'HIRED' AND a.updated_at >= ${oneWeekAgo})::bigint as hires_this_week,
      (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND a.status = 'HIRED' AND a.updated_at >= ${twoWeeksAgo} AND a.updated_at < ${oneWeekAgo})::bigint as hires_last_week,

      -- Interview stats
      (SELECT COUNT(*) FROM interviews i JOIN applications a ON i.application_id = a.id JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND i.scheduled_at >= ${startOfToday} AND i.scheduled_at < ${endOfToday} AND i.status = 'SCHEDULED')::bigint as interviews_today,
      (SELECT COUNT(*) FROM interviews i JOIN applications a ON i.application_id = a.id JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND i.created_at >= ${oneWeekAgo})::bigint as interviews_this_week,
      (SELECT COUNT(*) FROM interviews i JOIN applications a ON i.application_id = a.id JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND i.created_at >= ${twoWeeksAgo} AND i.created_at < ${oneWeekAgo})::bigint as interviews_last_week,

      -- Task stats
      (SELECT COUNT(*) FROM tasks WHERE company_id = ${companyId} AND status IN ('PENDING', 'IN_PROGRESS') AND due_date < ${startOfTodayUtc})::bigint as overdue_tasks,
      (SELECT COUNT(*) FROM tasks WHERE company_id = ${companyId} AND assignee_id = ${effectiveUserId} AND status IN ('PENDING', 'IN_PROGRESS') AND due_date < ${startOfTodayUtc})::bigint as user_overdue_tasks,

      -- Approval stats
      (SELECT COUNT(*) FROM job_publish_requests jpr JOIN jobs j ON jpr.job_id = j.id WHERE j.company_id = ${companyId} AND jpr.status = 'PENDING')::bigint as pending_approvals,

      -- Role-specific focus counts
      (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ${companyId} AND a.status = 'NEW')::bigint as new_apps_to_review,
      (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id
        WHERE j.company_id = ${companyId}
          AND a.status IN ('NEW', 'SCREENING', 'INTERVIEW', 'OFFER')
          AND COALESCE(
                (SELECT MAX(ac.created_at) FROM activities ac
                  WHERE ac.application_id = a.id AND ac.action LIKE ${STAGE_CHANGE_ACTION_PREFIX + "%"}),
                a.created_at
              ) < ${now}::timestamp - make_interval(days => CASE a.status::text
                    WHEN 'NEW' THEN ${STAGE_TARGET_DAYS.NEW}::int
                    WHEN 'SCREENING' THEN ${STAGE_TARGET_DAYS.SCREENING}::int
                    WHEN 'INTERVIEW' THEN ${STAGE_TARGET_DAYS.INTERVIEW}::int
                    ELSE ${STAGE_TARGET_DAYS.OFFER}::int END)
      )::bigint as past_target,
      (SELECT COUNT(*) FROM jobs WHERE company_id = ${companyId} AND status = 'ACTIVE' AND id NOT IN (SELECT DISTINCT job_id FROM applications))::bigint as jobs_no_applicants
  `;

  // ============================================================
  // PHASE 2: All detail/list queries in parallel
  // ============================================================
  const detailsPromise = Promise.all([
    // [0] Upcoming interviews (detail)
    prisma.interview.findMany({
      where: {
        application: { job: { companyId } },
        scheduledAt: { gte: now },
        status: "SCHEDULED",
      },
      include: {
        application: {
          include: { candidate: true, job: true },
        },
      },
      orderBy: { scheduledAt: "asc" },
      take: 5,
    }),

    // [1] Recent activities
    prisma.activity.findMany({
      where: { application: { job: { companyId } } },
      include: {
        user: { select: { id: true, fullName: true, avatarUrl: true } },
        application: { include: { candidate: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),

    // [2] Pending job publish requests (for tasks widget)
    prisma.jobPublishRequest.findMany({
      where: { job: { companyId }, status: "PENDING" },
      include: { job: true, requestedBy: { select: { fullName: true } } },
      take: 3,
    }),

    // [3] Pending offer applications (for tasks widget)
    prisma.application.findMany({
      where: { job: { companyId }, status: "OFFER" },
      include: { candidate: true, job: true },
      take: 3,
    }),

    // [4] Screening candidates (for suggested tasks)
    prisma.application.findMany({
      where: { job: { companyId }, status: "SCREENING" },
      include: {
        candidate: { select: { id: true, fullName: true } },
        guestApplicant: { select: { id: true, fullName: true } },
        job: { select: { title: true } },
      },
      take: 10,
      orderBy: { updatedAt: "asc" },
    }),

    // [5] Applications needing interview scheduling
    prisma.application.findMany({
      where: {
        job: { companyId },
        status: "INTERVIEW",
        interviews: { none: { status: "SCHEDULED" } },
      },
      include: {
        candidate: { select: { id: true, fullName: true } },
        guestApplicant: { select: { id: true, fullName: true } },
        job: { select: { title: true } },
      },
      take: 10,
      orderBy: { updatedAt: "asc" },
    }),


    // [6] Stale offer applications
    prisma.application.findMany({
      where: {
        job: { companyId },
        status: "OFFER",
        updatedAt: { lt: threeDaysAgo },
      },
      include: {
        candidate: { select: { id: true, fullName: true } },
        guestApplicant: { select: { id: true, fullName: true } },
        job: { select: { title: true } },
      },
      take: 10,
      orderBy: { updatedAt: "asc" },
    }),

    // [7] New applications (for suggested tasks)
    prisma.application.findMany({
      where: { job: { companyId }, status: "NEW" },
      include: {
        candidate: { select: { id: true, fullName: true } },
        guestApplicant: { select: { id: true, fullName: true } },
        job: { select: { title: true } },
      },
      take: 10,
      orderBy: { createdAt: "desc" },
    }),

    // [8] Jobs needing sourcing (active, no applications, older than 1 week)
    prisma.job.findMany({
      where: {
        companyId,
        status: "ACTIVE",
        createdAt: { lt: oneWeekAgo },
        applications: { none: {} },
      },
      select: { id: true, title: true },
      take: 10,
    }),
  ]);

  // Run stats query and detail queries in parallel
  const [statsRows, details] = await Promise.all([statsPromise, detailsPromise]);

  const s = statsRows[0];
  const toNum = (v: bigint | number | null | undefined): number => Number(v ?? 0);

  // Destructure detail results
  const [
    interviews,
    activities,
    pendingPublishRequests,
    pendingOfferApps,
    screeningCandidates,
    applicationsNeedingInterview,
    staleOfferApplications,
    newApplications,
    jobsNeedingSourcingList,
  ] = details;

  // Extract count values
  const activeJobs = toNum(s.active_jobs);
  const totalCandidates = toNum(s.total_candidates);
  const newThisWeek = toNum(s.new_this_week);
  const pipelineNew = toNum(s.pipeline_new);
  const pipelineScreening = toNum(s.pipeline_screening);
  const pipelineInterview = toNum(s.pipeline_interview);
  const pipelineOffer = toNum(s.pipeline_offer);
  const pipelineHired = toNum(s.pipeline_hired);
  const pipelineRejected = toNum(s.pipeline_rejected);
  const pendingJobApprovals = toNum(s.pending_approvals);
  const pendingOffers = pipelineOffer;
  const interviewsToday = toNum(s.interviews_today);
  const userOverdueTasks = toNum(s.user_overdue_tasks);

  // Weekly performance
  const candidatesThisWeek = toNum(s.new_this_week);
  const candidatesLastWeek = toNum(s.candidates_last_week);
  const interviewsThisWeek = toNum(s.interviews_this_week);
  const interviewsLastWeek = toNum(s.interviews_last_week);
  const offersThisWeek = toNum(s.offers_this_week);
  const offersLastWeek = toNum(s.offers_last_week);
  const hiresThisWeek = toNum(s.hires_this_week);
  const hiresLastWeek = toNum(s.hires_last_week);

  // null means there is nothing last week to compare with, so no percentage
  const calcChange = (current: number, previous: number): number | null => {
    if (previous === 0) return current > 0 ? null : 0;
    return Math.round(((current - previous) / previous) * 100);
  };

  // ============================================================
  // PHASE 3: Build focus items and suggested tasks from results
  // ============================================================
  const focusItems: FocusItem[] = [];
  const suggestedTasks: SuggestedTask[] = [];

  // Helper to map application to candidate info
  const mapAppToCandidate = (a: {
    id: string;
    jobId: string;
    candidate?: { id: string; fullName: string } | null;
    guestApplicant?: { id: string; fullName: string } | null;
    job?: { title: string } | null;
  }): SuggestedTaskCandidate => ({
    id: a.candidate?.id || a.guestApplicant?.id || a.id,
    applicationId: a.id,
    jobId: a.jobId,
    name: a.candidate?.fullName || a.guestApplicant?.fullName || "Unknown",
    jobTitle: a.job?.title || "Unknown",
  });

  // --- Common focus items ---
  if (userOverdueTasks > 0) {
    focusItems.push({
      id: "overdue-tasks",
      type: "overdue",
      count: userOverdueTasks,
      label: userOverdueTasks === 1 ? "overdue task" : "overdue tasks",
      href: "/dashboard/tasks",
      priority: "high",
    });
  }

  if (interviewsToday > 0) {
    focusItems.push({
      id: "interviews-today",
      type: "interview",
      count: interviewsToday,
      label: interviewsToday === 1 ? "interview today" : "interviews today",
      href: "/dashboard/candidates?stage=INTERVIEW",
      priority: "high",
    });
  }

  // --- Approver focus items (admins and hiring managers) ---
  if (canApproveJobs(userRole) && pendingJobApprovals > 0) {
    focusItems.push({
      id: "pending-job-approvals",
      type: "approval",
      count: pendingJobApprovals,
      label: pendingJobApprovals === 1 ? "job awaiting approval" : "jobs awaiting approval",
      href: "/dashboard/jobs/approvals",
      priority: "high",
    });
  }

  // --- Admin focus items ---
  if (userRole === "ADMIN") {
    if (pendingOffers > 0) {
      focusItems.push({
        id: "pending-offers",
        type: "approval",
        count: pendingOffers,
        label: pendingOffers === 1 ? "offer to process" : "offers to process",
        href: "/dashboard/candidates?stage=OFFER",
        priority: "medium",
      });
    }
  }

  // --- Recruiter focus items ---
  if (userRole === "RECRUITER" || userRole === "ADMIN") {
    const newAppsCount = toNum(s.new_apps_to_review);
    if (newAppsCount > 0) {
      focusItems.push({
        id: "new-applications",
        type: "review",
        count: newAppsCount,
        label: newAppsCount === 1 ? "new application to review" : "new applications to review",
        href: "/dashboard/candidates?stage=NEW",
        priority: "medium",
      });
    }

    const pastTargetCount = toNum(s.past_target);
    if (pastTargetCount > 0) {
      focusItems.push({
        id: "past-stage-target",
        type: "followup",
        count: pastTargetCount,
        label: pastTargetCount === 1 ? "candidate waiting too long" : "candidates waiting too long",
        href: "/dashboard/jobs",
        priority: "high",
        description: "Past the time target for their stage",
      });
    }

    const jobsNoApplicants = toNum(s.jobs_no_applicants);
    if (jobsNoApplicants > 0) {
      focusItems.push({
        id: "low-pipeline-jobs",
        type: "pipeline",
        count: jobsNoApplicants,
        label: jobsNoApplicants === 1 ? "job needs candidates" : "jobs need candidates",
        href: "/dashboard/jobs?filter=low-pipeline",
        priority: "low",
        description: "Active jobs with no applicants",
      });
    }
  }

  // --- Suggested tasks ---
  if ((userRole === "RECRUITER" || userRole === "ADMIN") && screeningCandidates.length > 0) {
    suggestedTasks.push({
      id: "review-screening",
      type: "review_candidates",
      title: "Review screening candidates",
      description: `${pipelineScreening} candidate${pipelineScreening > 1 ? "s" : ""} in screening - consider moving forward or rejecting`,
      href: "/dashboard/candidates?stage=SCREENING",
      priority: "medium",
      candidates: screeningCandidates.map(mapAppToCandidate),
    });
  }

  if (applicationsNeedingInterview.length > 0) {
    suggestedTasks.push({
      id: "schedule-interviews",
      type: "schedule_interviews",
      title: "Schedule pending interviews",
      description: `${applicationsNeedingInterview.length} candidate${applicationsNeedingInterview.length > 1 ? "s" : ""} in interview stage without scheduled interview`,
      href: "/dashboard/candidates?stage=INTERVIEW",
      priority: "high",
      candidates: applicationsNeedingInterview.map(mapAppToCandidate),
    });
  }

  if (staleOfferApplications.length > 0) {
    suggestedTasks.push({
      id: "follow-up-offers",
      type: "follow_up",
      title: "Follow up on pending offers",
      description: `${staleOfferApplications.length} offer${staleOfferApplications.length > 1 ? "s" : ""} pending for over 3 days`,
      href: "/dashboard/candidates?stage=OFFER",
      priority: "high",
      candidates: staleOfferApplications.map(mapAppToCandidate),
    });
  }

  if (newApplications.length > 0) {
    suggestedTasks.push({
      id: "review-new-applications",
      type: "review_candidates",
      title: "Review new applications",
      description: `${newApplications.length} new application${newApplications.length > 1 ? "s" : ""} awaiting review`,
      href: "/dashboard/candidates?stage=NEW",
      priority: "high",
      candidates: newApplications.map(mapAppToCandidate),
    });
  }

  if (jobsNeedingSourcingList.length > 0) {
    suggestedTasks.push({
      id: "source-candidates",
      type: "source_candidates",
      title: "Source candidates for open roles",
      description: `${jobsNeedingSourcingList.length} active job${jobsNeedingSourcingList.length > 1 ? "s" : ""} with no applicants`,
      href: "/dashboard/jobs",
      priority: "medium",
      candidates: jobsNeedingSourcingList.map((j) => ({
        id: j.id,
        applicationId: j.id,
        jobId: j.id,
        name: j.title,
        jobTitle: "No applicants yet",
      })),
    });
  }

  return {
    metrics: { activeJobs, totalCandidates, newThisWeek },
    approvals: { offers: pendingOffers, jobs: pendingJobApprovals },
    upcomingInterviews: interviews.map((i) => ({
      id: i.id,
      applicationId: i.applicationId,
      candidateId: i.application.candidate?.id,
      candidateName: i.application.candidate?.fullName || "Unknown",
      jobTitle: i.application.job?.title || "Unknown",
      scheduledAt: i.scheduledAt,
      duration: i.durationMinutes || 30,
      type: i.type,
      meetingUrl: i.meetingUrl,
      location: i.location,
    })),
    activities: activities.map((a) => ({
      id: a.id,
      user: a.user?.fullName || "System",
      action: a.action,
      candidate: a.application?.candidate?.fullName,
      time: a.createdAt,
      metadata: a.metadata,
    })),
    tasks: [
      ...pendingPublishRequests.map((pr) => ({
        id: pr.job.id,
        type: "approval",
        title: "Approve job",
        highlight: pr.job.title,
        suffix: `by ${pr.requestedBy.fullName}`,
        priority: true,
      })),
      ...pendingOfferApps.map((a) => ({
        id: a.id,
        type: "offer",
        title: "Create an offer for",
        highlight: a.candidate?.fullName || "Unknown",
        suffix: `for ${a.job?.title || "Unknown"}`,
        priority: true,
      })),
    ],
    pipeline: {
      new: pipelineNew,
      screening: pipelineScreening,
      interview: pipelineInterview,
      offer: pipelineOffer,
      rejected: pipelineRejected,
      hired: pipelineHired,
    },
    weeklyPerformance: {
      candidatesAdded: {
        current: candidatesThisWeek,
        change: calcChange(candidatesThisWeek, candidatesLastWeek),
      },
      interviewsScheduled: {
        current: interviewsThisWeek,
        change: calcChange(interviewsThisWeek, interviewsLastWeek),
      },
      offersExtended: {
        current: offersThisWeek,
        change: calcChange(offersThisWeek, offersLastWeek),
      },
      hiresMade: {
        current: hiresThisWeek,
        change: calcChange(hiresThisWeek, hiresLastWeek),
      },
    },
    todaysFocus: {
      items: focusItems,
      overdueTasks: userOverdueTasks,
      interviewsToday,
      pendingReviews: pipelineNew,
      pendingApprovals: userRole === "ADMIN" ? pendingJobApprovals + pendingOffers : 0,
    },
    suggestedTasks,
  };
}
