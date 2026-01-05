import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { cacheAside, CACHE_KEYS, CACHE_TTL } from "@/lib/redis";

// Set revalidation time for ISR-like behavior
export const revalidate = 300; // 5 minutes

// GET /api/careers/jobs - Get all published/open jobs (public API)
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const department = searchParams.get("department");
    const location = searchParams.get("location");
    const employmentType = searchParams.get("employmentType");
    const search = searchParams.get("search");
    const companyId = searchParams.get("companyId");

    // Build cache key based on filters
    // For filtered queries, skip Redis cache (use ISR only)
    const hasFilters = department || location || employmentType || search;
    const cacheKey = companyId
      ? CACHE_KEYS.careerJobs(companyId)
      : CACHE_KEYS.allPublicJobs();

    // Build where clause - show ACTIVE + PUBLIC jobs only
    const where: Record<string, unknown> = {
      status: "ACTIVE",
      visibility: "PUBLIC",
    };

    if (companyId) {
      where.companyId = companyId;
    }

    if (department) {
      where.department = department;
    }

    if (location) {
      where.location = { contains: location, mode: "insensitive" };
    }

    if (employmentType) {
      where.employmentType = employmentType;
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { department: { contains: search, mode: "insensitive" } },
      ];
    }

    // Fetcher function for database queries
    const fetchJobs = async () => {
      const [jobs, allJobs] = await Promise.all([
        prisma.job.findMany({
          where,
          select: {
            id: true,
            title: true,
            department: true,
            location: true,
            employmentType: true,
            salaryMin: true,
            salaryMax: true,
            salaryCurrency: true,
            description: true,
            createdAt: true,
            company: {
              select: {
                id: true,
                name: true,
                logoUrl: true,
                industry: true,
              },
            },
            _count: {
              select: {
                applications: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        // Get unique departments and locations for filters (only from public jobs)
        prisma.job.findMany({
          where: { status: "ACTIVE", visibility: "PUBLIC" },
          select: {
            department: true,
            location: true,
            employmentType: true,
          },
        }),
      ]);

      const departments = [...new Set(allJobs.map((j) => j.department).filter(Boolean))];
      const locations = [...new Set(allJobs.map((j) => j.location).filter(Boolean))];
      const employmentTypes = [...new Set(allJobs.map((j) => j.employmentType).filter(Boolean))];

      return {
        jobs,
        filters: {
          departments,
          locations,
          employmentTypes,
        },
      };
    };

    // Use Redis cache for unfiltered queries, direct fetch for filtered
    const result = hasFilters
      ? await fetchJobs()
      : await cacheAside(cacheKey, fetchJobs, CACHE_TTL.MEDIUM);

    return NextResponse.json(
      {
        success: true,
        data: result.jobs,
        filters: result.filters,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      }
    );
  } catch (error) {
    console.error("Error fetching public jobs:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch jobs" },
      { status: 500 }
    );
  }
}
