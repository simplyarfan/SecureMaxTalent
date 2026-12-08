import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { cacheAside, CACHE_KEYS, CACHE_TTL } from "@/lib/redis";
import { getSession } from "@/lib/portal-auth";

// Reads query parameters (and sometimes the session), so it always runs per request.
// Shared caching is handled by Redis and the CDN headers below.
export const dynamic = "force-dynamic";

// GET /api/careers/jobs - Get all published/open jobs (public API)
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const department = searchParams.get("department");
    const location = searchParams.get("location");
    const employmentType = searchParams.get("employmentType");
    const search = searchParams.get("search");
    const companyId = searchParams.get("companyId");
    const excludeApplied = searchParams.get("excludeApplied") === "true";

    // Get applied job IDs if user is authenticated and excludeApplied is true
    let appliedJobIds: string[] = [];
    if (excludeApplied) {
      try {
        const session = await getSession();
        if (session?.accountId) {
          // Get all job IDs the user has applied to (via their candidates)
          const applications = await prisma.application.findMany({
            where: {
              candidate: {
                accountId: session.accountId,
              },
            },
            select: {
              jobId: true,
            },
          });
          appliedJobIds = applications.map((app) => app.jobId);
        }
      } catch {
        // If session check fails, just don't exclude any jobs
      }
    }

    // Build cache key based on filters
    // For filtered queries or user-specific queries, skip Redis cache (use ISR only)
    const hasFilters = department || location || employmentType || search || excludeApplied;
    const cacheKey = companyId
      ? CACHE_KEYS.careerJobs(companyId)
      : CACHE_KEYS.allPublicJobs();

    // Build where clause - show ACTIVE + PUBLIC jobs only
    const where: Record<string, unknown> = {
      status: "ACTIVE",
      visibility: "PUBLIC",
    };

    // Exclude jobs the user has already applied to
    if (appliedJobIds.length > 0) {
      where.id = { notIn: appliedJobIds };
    }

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

    // Fetch jobs
    const fetchJobs = async () => {
      return prisma.job.findMany({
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
      });
    };

    // Fetch filter options separately with longer cache (changes rarely)
    const fetchFilters = async () => {
      const filterJobs = await prisma.job.findMany({
        where: { status: "ACTIVE", visibility: "PUBLIC" },
        select: {
          department: true,
          location: true,
          employmentType: true,
        },
      });
      return {
        departments: [...new Set(filterJobs.map((j) => j.department).filter(Boolean))],
        locations: [...new Set(filterJobs.map((j) => j.location).filter(Boolean))],
        employmentTypes: [...new Set(filterJobs.map((j) => j.employmentType).filter(Boolean))],
      };
    };

    // Always cache filter options (they change rarely)
    const filtersPromise = cacheAside("career:filters:all", fetchFilters, CACHE_TTL.LONG);

    // Cache jobs for unfiltered queries, direct fetch for filtered
    const jobsPromise = hasFilters
      ? fetchJobs()
      : cacheAside(cacheKey, fetchJobs, CACHE_TTL.MEDIUM);

    const [jobs, filters] = await Promise.all([jobsPromise, filtersPromise]);

    const result = { jobs, filters };

    return NextResponse.json(
      {
        success: true,
        data: result.jobs,
        filters: result.filters,
      },
      {
        headers: {
          // Responses filtered by the signed-in candidate must never be shared by a CDN
          "Cache-Control": excludeApplied
            ? "private, no-store"
            : "public, s-maxage=300, stale-while-revalidate=600",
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
