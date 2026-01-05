import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { cacheAside, CACHE_TTL } from "@/lib/redis";

// GET /api/analytics - Get analytics data
export async function GET() {
  try {
    // Get the first company (for demo purposes)
    const company = await prisma.company.findFirst();
    if (!company) {
      return NextResponse.json({
        success: true,
        data: {
          overview: {
            totalJobs: 0,
            activeJobs: 0,
            totalCandidates: 0,
            totalApplications: 0,
            hiredCandidates: 0,
            upcomingInterviews: 0,
            conversionRate: 0,
          },
          trends: {
            candidatesLast30Days: 0,
            candidateTrend: 0,
            applicationsLast30Days: 0,
            hiredLast30Days: 0,
          },
          pipeline: [],
          departments: [],
          topJobs: [],
        },
      });
    }
    const companyId = company.id;

    // Use Redis cache for analytics (1 minute TTL - data doesn't need to be real-time)
    const analyticsData = await cacheAside(
      `analytics:${companyId}`,
      async () => {
        // Get time ranges
        const now = new Date();
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

        // Get all metrics in parallel
        const [
          totalJobs,
          activeJobs,
          totalCandidates,
          candidatesLast30Days,
          candidatesPrev30Days,
          totalApplications,
          applicationsLast30Days,
          applicationsByStatus,
          hiredCandidates,
          hiredLast30Days,
          interviews,
          jobsByDepartment,
          applicationsByJob,
        ] = await Promise.all([
          // Total jobs
          prisma.job.count({ where: { companyId } }),
          // Active jobs
          prisma.job.count({ where: { companyId, status: "ACTIVE" } }),
          // Total candidates
          prisma.candidate.count({ where: { companyId } }),
          // Candidates last 30 days
          prisma.candidate.count({
            where: { companyId, createdAt: { gte: thirtyDaysAgo } },
          }),
          // Candidates previous 30 days (for trend)
          prisma.candidate.count({
            where: {
              companyId,
              createdAt: { gte: sixtyDaysAgo, lt: thirtyDaysAgo },
            },
          }),
          // Total applications
          prisma.application.count({
            where: { job: { companyId } },
          }),
          // Applications last 30 days
          prisma.application.count({
            where: { job: { companyId }, createdAt: { gte: thirtyDaysAgo } },
          }),
          // Applications by status
          prisma.application.groupBy({
            by: ["status"],
            where: { job: { companyId } },
            _count: true,
          }),
          // Hired candidates
          prisma.application.count({
            where: { job: { companyId }, status: "HIRED" },
          }),
          // Hired last 30 days
          prisma.application.count({
            where: {
              job: { companyId },
              status: "HIRED",
              updatedAt: { gte: thirtyDaysAgo },
            },
          }),
          // Upcoming interviews
          prisma.interview.count({
            where: {
              application: { job: { companyId } },
              scheduledAt: { gte: now },
              status: "SCHEDULED",
            },
          }),
          // Jobs by department
          prisma.job.groupBy({
            by: ["department"],
            where: { companyId, department: { not: null } },
            _count: true,
          }),
          // Top jobs by application count
          prisma.application.groupBy({
            by: ["jobId"],
            where: { job: { companyId } },
            _count: true,
            orderBy: { _count: { jobId: "desc" } },
            take: 5,
          }),
        ]);

        // Get job titles for the top jobs
        const topJobIds = applicationsByJob.map((a) => a.jobId);
        const topJobs = await prisma.job.findMany({
          where: { id: { in: topJobIds } },
          select: { id: true, title: true },
        });

        const topJobsWithCounts = applicationsByJob.map((app) => ({
          jobId: app.jobId,
          title: topJobs.find((j) => j.id === app.jobId)?.title || "Unknown",
          applications: app._count,
        }));

        // Calculate trends
        const candidateTrend =
          candidatesPrev30Days > 0
            ? Math.round(
                ((candidatesLast30Days - candidatesPrev30Days) / candidatesPrev30Days) * 100
              )
            : 100;

        // Calculate conversion rate (applications to hired)
        const conversionRate =
          totalApplications > 0
            ? Math.round((hiredCandidates / totalApplications) * 100)
            : 0;

        // Format applications by status for pie chart
        const pipelineData = applicationsByStatus.map((item) => ({
          name: item.status,
          value: item._count,
        }));

        // Format jobs by department
        const departmentData = jobsByDepartment.map((item) => ({
          name: item.department || "Other",
          value: item._count,
        }));

        return {
          overview: {
            totalJobs,
            activeJobs,
            totalCandidates,
            totalApplications,
            hiredCandidates,
            upcomingInterviews: interviews,
            conversionRate,
          },
          trends: {
            candidatesLast30Days,
            candidateTrend,
            applicationsLast30Days,
            hiredLast30Days,
          },
          pipeline: pipelineData,
          departments: departmentData,
          topJobs: topJobsWithCounts,
        };
      },
      CACHE_TTL.SHORT // 1 minute - analytics doesn't need to be real-time
    );

    return NextResponse.json({
      success: true,
      data: analyticsData,
    });
  } catch (error) {
    console.error("Error fetching analytics:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch analytics data" },
      { status: 500 }
    );
  }
}
