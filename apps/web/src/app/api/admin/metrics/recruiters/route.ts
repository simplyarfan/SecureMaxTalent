import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cacheGet, cacheSet } from "@/lib/redis";

const CACHE_TTL = 60; // 1 minute cache

// GET /api/admin/metrics/recruiters - Get per-recruiter performance metrics
export async function GET(request: Request) {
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
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const recruiterId = searchParams.get("recruiterId");

    // Try cache first (cache key includes query params)
    const cacheKey = `metrics:recruiters:${companyId}:${startDate || "all"}:${endDate || "now"}:${recruiterId || "all"}`;
    const cached = await cacheGet<Record<string, unknown>>(cacheKey);
    if (cached) {
      return NextResponse.json({ success: true, ...cached, cached: true });
    }

    const dateFilter: Record<string, unknown> = {};
    if (startDate) {
      dateFilter.gte = new Date(startDate);
    }
    if (endDate) {
      dateFilter.lte = new Date(endDate);
    }

    // Get all team members (RECRUITER, ADMIN, and HIRING_MANAGER)
    const recruiters = await prisma.user.findMany({
      where: {
        companyId,
        role: { in: ["ADMIN", "RECRUITER", "HIRING_MANAGER"] },
        ...(recruiterId && { id: recruiterId }),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        avatarUrl: true,
      },
    });

    // Get metrics for each recruiter
    const recruiterMetrics = await Promise.all(
      recruiters.map(async (recruiter) => {
        const [
          jobsCreated,
          candidatesAdded,
          applicationsProcessed,
          hires,
          avgTimeToHire,
        ] = await Promise.all([
          // Jobs created by this recruiter
          prisma.job.count({
            where: {
              companyId,
              createdById: recruiter.id,
              ...(Object.keys(dateFilter).length > 0 && {
                createdAt: dateFilter,
              }),
            },
          }),
          // Candidates added by this recruiter
          prisma.candidate.count({
            where: {
              companyId,
              addedById: recruiter.id,
              ...(Object.keys(dateFilter).length > 0 && {
                createdAt: dateFilter,
              }),
            },
          }),
          // Applications on jobs created by this recruiter
          prisma.application.count({
            where: {
              job: {
                companyId,
                createdById: recruiter.id,
              },
              ...(Object.keys(dateFilter).length > 0 && {
                createdAt: dateFilter,
              }),
            },
          }),
          // Hires from jobs created by this recruiter
          prisma.application.count({
            where: {
              job: {
                companyId,
                createdById: recruiter.id,
              },
              status: "HIRED",
              ...(Object.keys(dateFilter).length > 0 && {
                updatedAt: dateFilter,
              }),
            },
          }),
          // Average time to hire (hired applications)
          prisma.application.findMany({
            where: {
              job: {
                companyId,
                createdById: recruiter.id,
              },
              status: "HIRED",
              ...(Object.keys(dateFilter).length > 0 && {
                updatedAt: dateFilter,
              }),
            },
            select: {
              createdAt: true,
              updatedAt: true,
            },
          }),
        ]);

        // Calculate average days to hire
        let avgDaysToHire = 0;
        if (avgTimeToHire.length > 0) {
          const totalDays = avgTimeToHire.reduce((sum, app) => {
            const days =
              (app.updatedAt.getTime() - app.createdAt.getTime()) /
              (1000 * 60 * 60 * 24);
            return sum + days;
          }, 0);
          avgDaysToHire = Math.round((totalDays / avgTimeToHire.length) * 10) / 10;
        }

        return {
          recruiter: {
            id: recruiter.id,
            fullName: recruiter.fullName,
            email: recruiter.email,
            role: recruiter.role,
            avatarUrl: recruiter.avatarUrl,
          },
          metrics: {
            jobsCreated,
            candidatesAdded,
            applicationsProcessed,
            hires,
            avgDaysToHire,
            conversionRate:
              applicationsProcessed > 0
                ? Math.round((hires / applicationsProcessed) * 100 * 100) / 100
                : 0,
          },
        };
      })
    );

    const responseData = {
      data: {
        recruiters: recruiterMetrics,
        period: {
          startDate: startDate || "all-time",
          endDate: endDate || "now",
        },
      },
    };

    // Cache the results
    await cacheSet(cacheKey, responseData, CACHE_TTL);

    return NextResponse.json({ success: true, ...responseData });
  } catch (error) {
    console.error("Error fetching recruiter metrics:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch metrics" },
      { status: 500 }
    );
  }
}
