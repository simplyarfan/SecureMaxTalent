import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cacheGet, cacheSet } from "@/lib/redis";

const CACHE_TTL = 60; // 1 minute cache
const MS_PER_DAY = 24 * 60 * 60 * 1000;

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

    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (startDate) dateFilter.gte = new Date(startDate);
    if (endDate) dateFilter.lte = new Date(endDate);
    if ((dateFilter.gte && isNaN(dateFilter.gte.getTime())) || (dateFilter.lte && isNaN(dateFilter.lte.getTime()))) {
      return NextResponse.json({ success: false, error: "Dates must be valid, like 2026-12-01" }, { status: 400 });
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

    // Four grouped queries for the whole team, instead of five queries per person
    const ids = recruiters.map((r) => r.id);
    const hasDates = Object.keys(dateFilter).length > 0;
    const [jobGroups, candidateGroups, applications] = await Promise.all([
      prisma.job.groupBy({
        by: ["createdById"],
        where: { companyId, createdById: { in: ids }, ...(hasDates && { createdAt: dateFilter }) },
        _count: { _all: true },
      }),
      prisma.candidate.groupBy({
        by: ["addedById"],
        where: { companyId, addedById: { in: ids }, ...(hasDates && { createdAt: dateFilter }) },
        _count: { _all: true },
      }),
      prisma.application.findMany({
        where: { job: { companyId, createdById: { in: ids } } },
        select: { status: true, createdAt: true, updatedAt: true, job: { select: { createdById: true } } },
      }),
    ]);

    const jobsBy = new Map(jobGroups.map((g) => [g.createdById, g._count._all]));
    const candidatesBy = new Map(candidateGroups.map((g) => [g.addedById, g._count._all]));
    const inRange = (d: Date) =>
      (!dateFilter.gte || d >= dateFilter.gte) && (!dateFilter.lte || d <= dateFilter.lte);

    const recruiterMetrics = recruiters.map((recruiter) => {
      const mine = applications.filter((a) => a.job.createdById === recruiter.id);
      // Same date rules as before: processed by when they applied, hires by when they were hired
      const applicationsProcessed = mine.filter((a) => inRange(a.createdAt)).length;
      const hired = mine.filter((a) => a.status === "HIRED" && inRange(a.updatedAt));
      const hires = hired.length;
      const avgDaysToHire =
        hires > 0
          ? Math.round((hired.reduce((sum, a) => sum + (a.updatedAt.getTime() - a.createdAt.getTime()) / MS_PER_DAY, 0) / hires) * 10) / 10
          : 0;

      return {
        recruiter: {
          id: recruiter.id,
          fullName: recruiter.fullName,
          email: recruiter.email,
          role: recruiter.role,
          avatarUrl: recruiter.avatarUrl,
        },
        metrics: {
          jobsCreated: jobsBy.get(recruiter.id) ?? 0,
          candidatesAdded: candidatesBy.get(recruiter.id) ?? 0,
          applicationsProcessed,
          hires,
          avgDaysToHire,
          conversionRate: applicationsProcessed > 0 ? Math.round((hires / applicationsProcessed) * 100 * 100) / 100 : 0,
        },
      };
    });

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
