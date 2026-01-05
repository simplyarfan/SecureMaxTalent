import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { cacheAside, CACHE_KEYS, CACHE_TTL } from "@/lib/redis";

// ISR-like caching for public job details
export const revalidate = 300; // 5 minutes

// GET /api/careers/jobs/[id] - Get single job details (public API)
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Use Redis cache-aside pattern
    const job = await cacheAside(
      CACHE_KEYS.careerJob(id),
      async () => {
        return prisma.job.findUnique({
          where: { id },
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
            requirements: true,
            requiredSkills: true,
            preferredSkills: true,
            benefits: true,
            status: true,
            createdAt: true,
            company: {
              select: {
                id: true,
                name: true,
                logoUrl: true,
                website: true,
                industry: true,
              },
            },
          },
        });
      },
      CACHE_TTL.MEDIUM
    );

    if (!job) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    // Return job with status - frontend will handle display for non-active jobs
    // Only completely hide DRAFT jobs (they shouldn't be accessible publicly)
    if (job.status === "DRAFT") {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, data: job },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      }
    );
  } catch (error) {
    console.error("Error fetching job:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch job" },
      { status: 500 }
    );
  }
}
