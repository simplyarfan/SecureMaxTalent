import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cacheGet, cacheSet } from "@/lib/redis";

const CACHE_TTL = 60; // 1 minute cache

// GET /api/admin/metrics/overview - Get company overview metrics
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    // Allow both ADMIN and HIRING_MANAGER to view metrics
    if (user.role !== "ADMIN" && user.role !== "HIRING_MANAGER") {
      return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
    }

    const companyId = user.companyId;

    // Try cache first
    const cacheKey = `metrics:overview:${companyId}`;
    const cached = await cacheGet<Record<string, unknown>>(cacheKey);
    if (cached) {
      return NextResponse.json({ success: true, data: cached, cached: true });
    }
    const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

    const [
      totalUsers,
      activeUsers,
      totalJobs,
      activeJobs,
      totalCandidates,
      totalApplications,
      applicationsThisMonth,
      hiredThisMonth,
      applicationsByStatus,
    ] = await Promise.all([
      prisma.user.count({ where: { companyId } }),
      prisma.user.count({ where: { companyId, isActive: true } }),
      prisma.job.count({ where: { companyId } }),
      prisma.job.count({ where: { companyId, status: "ACTIVE" } }),
      prisma.candidate.count({ where: { companyId } }),
      prisma.application.count({
        where: { job: { companyId } },
      }),
      prisma.application.count({
        where: {
          job: { companyId },
          createdAt: { gte: startOfMonth },
        },
      }),
      prisma.application.count({
        where: {
          job: { companyId },
          status: "HIRED",
          updatedAt: { gte: startOfMonth },
        },
      }),
      prisma.application.groupBy({
        by: ["status"],
        where: { job: { companyId } },
        _count: true,
      }),
    ]);

    const statusCounts = applicationsByStatus.reduce(
      (acc, item) => ({
        ...acc,
        [item.status]: item._count,
      }),
      {} as Record<string, number>
    );

    const metrics = {
      team: {
        total: totalUsers,
        active: activeUsers,
      },
      jobs: {
        total: totalJobs,
        active: activeJobs,
      },
      candidates: {
        total: totalCandidates,
      },
      applications: {
        total: totalApplications,
        thisMonth: applicationsThisMonth,
        hiredThisMonth,
        byStatus: statusCounts,
      },
      conversionRate:
        totalApplications > 0
          ? Math.round(((statusCounts["HIRED"] || 0) / totalApplications) * 100 * 100) / 100
          : 0,
    };

    // Cache the results
    await cacheSet(cacheKey, metrics, CACHE_TTL);

    return NextResponse.json({ success: true, data: metrics });
  } catch (error) {
    console.error("Error fetching overview metrics:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch metrics" },
      { status: 500 }
    );
  }
}
