import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { cacheAside, CACHE_KEYS, CACHE_TTL } from "@/lib/redis";

// GET /api/dashboard - Get dashboard stats
export async function GET() {
  try {
    // Get the first company (for demo purposes)
    const company = await prisma.company.findFirst();
    if (!company) {
      return NextResponse.json({
        success: true,
        data: {
          metrics: { activeJobs: 0, totalCandidates: 0, newThisWeek: 0 },
          approvals: { offers: 0, jobs: 0 },
          upcomingInterviews: [],
          activities: [],
          tasks: [],
        },
      });
    }
    const companyId = company.id;

    // Use Redis cache for dashboard stats (1 minute TTL for real-time feel)
    const dashboardData = await cacheAside(
      CACHE_KEYS.dashboardStats(companyId),
      () => fetchDashboardData(companyId),
      CACHE_TTL.SHORT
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

// Extracted dashboard data fetching logic
async function fetchDashboardData(companyId: string) {
  // Get counts in parallel for speed
  const [activeJobs, totalCandidates, newThisWeek, interviews, pendingOffers, activities, pendingJobApprovals, tasks] = await Promise.all([
    prisma.job.count({
      where: { companyId, status: "ACTIVE" },
    }),
    prisma.candidate.count({
      where: { companyId },
    }),
    prisma.candidate.count({
      where: {
        companyId,
        createdAt: {
          gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        },
      },
    }),
    prisma.interview.findMany({
      where: {
        application: {
          job: { companyId },
        },
        scheduledAt: {
          gte: new Date(),
        },
        status: "SCHEDULED",
      },
      include: {
        application: {
          include: {
            candidate: true,
            job: true,
          },
        },
      },
      orderBy: { scheduledAt: "asc" },
      take: 5,
    }),
    // Pending approvals (applications in OFFER status)
    prisma.application.count({
      where: {
        job: { companyId },
        status: "OFFER",
      },
    }),
    // Recent activities
    prisma.activity.findMany({
      where: {
        application: {
          job: { companyId },
        },
      },
      include: {
        user: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
        application: {
          include: {
            candidate: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    // Pending job publish requests
    prisma.jobPublishRequest.count({
      where: {
        job: { companyId },
        status: "PENDING",
      },
    }),
    // Tasks: job approvals and offers
    Promise.all([
      prisma.jobPublishRequest.findMany({
        where: { job: { companyId }, status: "PENDING" },
        include: {
          job: true,
          requestedBy: { select: { fullName: true } },
        },
        take: 3,
      }),
      prisma.application.findMany({
        where: {
          job: { companyId },
          status: "OFFER",
        },
        include: {
          candidate: true,
          job: true,
        },
        take: 3,
      }),
    ]),
  ]);

  return {
    metrics: {
      activeJobs,
      totalCandidates,
      newThisWeek,
    },
    approvals: {
      offers: pendingOffers,
      jobs: pendingJobApprovals,
    },
    upcomingInterviews: interviews.map((i) => ({
      id: i.id,
      candidate: i.application.candidate?.fullName || 'Unknown',
      job: i.application.job?.title || 'Unknown',
      scheduledAt: i.scheduledAt,
      durationMinutes: i.durationMinutes,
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
      ...tasks[0].map((pr) => ({
        id: pr.job.id,
        type: "approval",
        title: "Approve job",
        highlight: pr.job.title,
        suffix: `by ${pr.requestedBy.fullName}`,
        priority: true,
      })),
      ...tasks[1].map((a) => ({
        id: a.id,
        type: "offer",
        title: "Create an offer for",
        highlight: a.candidate?.fullName || 'Unknown',
        suffix: `for ${a.job?.title || 'Unknown'}`,
        priority: true,
      })),
    ],
  };
}
