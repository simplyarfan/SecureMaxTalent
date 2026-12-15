import { NextResponse, after } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  parsePaginationParams,
  calculateSkip,
  createPaginatedResponse,
} from "@/lib/pagination";
import { cacheAside, cacheDelete, invalidateJobCaches, CACHE_KEYS, CACHE_TTL } from "@/lib/redis";
import { canApproveJobs, notifyJobApprovers } from "@/lib/job-approvals";
import { notifyJobAlerts } from "@/lib/job-alerts";
import { refreshCareersSite } from "@/lib/careers-refresh";
import type { JobStatus } from "@prisma/client";

const JOB_STATUSES = new Set<string>(["DRAFT", "ACTIVE", "PAUSED", "ARCHIVED"]);
const JOB_SORTS = new Set(["newest", "oldest", "title", "applicants"]);

// GET /api/jobs - List all jobs with filters and pagination
export async function GET(request: Request) {
  try {
    // Get the authenticated user
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    const companyId = authUser.companyId;

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");
    // Ignore unknown values instead of letting Prisma throw on a bad enum
    const statusParam = searchParams.get("status");
    const status = statusParam && JOB_STATUSES.has(statusParam) ? (statusParam as JobStatus) : null;
    const department = searchParams.get("department");
    const sortParam = searchParams.get("sort");
    const sort = sortParam && JOB_SORTS.has(sortParam) ? sortParam : "newest";

    // Parse pagination params
    const paginationParams = parsePaginationParams(searchParams);
    const { page, limit, sortOrder } = paginationParams;
    const skip = calculateSkip(page!, limit!);

    // Build where clause once
    const whereClause = {
      companyId,
      ...(search && {
        OR: [
          { title: { contains: search, mode: "insensitive" as const } },
          { description: { contains: search, mode: "insensitive" as const } },
        ],
      }),
      ...(status && { status }),
      ...(department && { department }),
    };

    // Build cache key based on filters
    const cacheKey = `${CACHE_KEYS.jobs(companyId)}:${search || "all"}:${status || "all"}:${department || "all"}:${page}:${limit}:${sortOrder}:${sort}`;

    const jobsWithPipeline = await cacheAside(
      cacheKey,
      async () => {
        // Get total count and jobs in parallel (without loading all application rows)
        const [totalCount, jobsList] = await Promise.all([
          prisma.job.count({ where: whereClause }),
          prisma.job.findMany({
            where: whereClause,
            select: {
              id: true,
              title: true,
              description: true,
              location: true,
              employmentType: true,
              salaryMin: true,
              salaryMax: true,
              salaryCurrency: true,
              department: true,
              status: true,
              createdById: true,
              publishedAt: true,
              createdAt: true,
              updatedAt: true,
              visibility: true,
              requiredSkills: true,
              createdBy: {
                select: { id: true, fullName: true, avatarUrl: true },
              },
              publishRequests: {
                where: {
                  status: { in: ["APPROVED", "PUBLISHED"] },
                },
                orderBy: { createdAt: "desc" },
                take: 1,
                select: {
                  id: true,
                  status: true,
                  approvedBy: {
                    select: { id: true, fullName: true },
                  },
                },
              },
              _count: {
                select: { applications: true },
              },
            },
            orderBy:
              sort === "title"
                ? { title: "asc" as const }
                : sort === "applicants"
                  ? { applications: { _count: "desc" as const } }
                  : { createdAt: sort === "oldest" ? ("asc" as const) : sortOrder },
            skip,
            take: limit,
          }),
        ]);

        // Get pipeline counts with a single groupBy query instead of fetching all application rows
        const jobIds = jobsList.map((j) => j.id);
        const pipelineCounts = jobIds.length > 0
          ? await prisma.application.groupBy({
              by: ["jobId", "status"],
              where: { jobId: { in: jobIds } },
              _count: true,
            })
          : [];

        // Who was hired on each job, so closed jobs can name them
        const hires = jobIds.length > 0
          ? await prisma.application.findMany({
              where: { jobId: { in: jobIds }, status: "HIRED" },
              select: { jobId: true, candidate: { select: { fullName: true } } },
              orderBy: { updatedAt: "asc" },
            })
          : [];
        const hiredNamesByJob = new Map<string, string[]>();
        for (const hire of hires) {
          if (!hire.candidate) continue;
          hiredNamesByJob.set(hire.jobId, [...(hiredNamesByJob.get(hire.jobId) ?? []), hire.candidate.fullName]);
        }

        // Build a lookup map: jobId -> { status: count }
        const pipelineMap = new Map<string, Record<string, number>>();
        for (const row of pipelineCounts) {
          if (!pipelineMap.has(row.jobId)) {
            pipelineMap.set(row.jobId, {});
          }
          pipelineMap.get(row.jobId)![row.status] = row._count;
        }

        // Merge pipeline stats into jobs
        const result = jobsList.map((job) => {
          const counts = pipelineMap.get(job.id) || {};
          const pipeline = {
            new: counts["NEW"] || 0,
            screening: counts["SCREENING"] || 0,
            interview: counts["INTERVIEW"] || 0,
            offer: counts["OFFER"] || 0,
            hired: counts["HIRED"] || 0,
            rejected: counts["REJECTED"] || 0,
            withdrawn: counts["WITHDRAWN"] || 0,
          };

          const approvedRequest = job.publishRequests[0];
          const approvedBy = approvedRequest?.approvedBy || null;
          const approvedByInfo = approvedBy && approvedBy.id !== job.createdById
            ? { id: approvedBy.id, fullName: approvedBy.fullName }
            : null;

          return {
            ...job,
            pipeline,
            hiredNames: hiredNamesByJob.get(job.id) ?? [],
            totalApplications: job._count.applications,
            approvedBy: approvedByInfo,
          };
        });

        return { total: totalCount, data: result };
      },
      CACHE_TTL.MEDIUM // 5 minutes
    );

    const { total, data: jobs } = jobsWithPipeline;

    // Jobs per status for the list's tabs (ignores the status filter itself)
    const statusRows = await prisma.job.groupBy({
      by: ["status"],
      where: { ...whereClause, status: undefined },
      _count: true,
    });
    const statusCounts = Object.fromEntries(statusRows.map((row) => [row.status, row._count]));

    // Return paginated response
    const response = createPaginatedResponse(jobs, total, paginationParams);
    return NextResponse.json({ success: true, ...response, statusCounts });
  } catch (error) {
    console.error("Error fetching jobs:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch jobs" },
      { status: 500 }
    );
  }
}

// POST /api/jobs - Create a new job
export async function POST(request: Request) {
  try {
    // Get the authenticated user who is creating the job
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();

    // Use the authenticated user's company
    const companyId = authUser.companyId;
    const createdById = authUser.id;

    // Admins and hiring managers can publish directly (status: "ACTIVE");
    // everyone else goes through the draft and approval workflow.
    const wantsToPublish = body.status === "ACTIVE";
    const canPublishDirectly = canApproveJobs(authUser.role) && wantsToPublish;

    const jobStatus = canPublishDirectly ? "ACTIVE" : "DRAFT";

    const job = await prisma.job.create({
      data: {
        title: body.title,
        description: body.description,
        location: body.location,
        employmentType: body.employmentType || "FULL_TIME",
        salaryMin: body.salaryMin,
        salaryMax: body.salaryMax,
        salaryCurrency: body.salaryCurrency || "SAR",
        requirements: body.requirements || [],
        requiredSkills: body.requiredSkills || [],
        preferredSkills: body.preferredSkills || [],
        benefits: body.benefits || [],
        department: body.department,
        status: jobStatus,
        companyId,
        createdById,
        // Set publishedAt and visibility if publishing directly
        ...(canPublishDirectly && { publishedAt: new Date(), visibility: "PUBLIC" as const }),
      },
    });

    // Create job snapshot for audit trail
    const jobSnapshot = {
      title: job.title,
      description: job.description,
      location: job.location,
      employmentType: job.employmentType,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      salaryCurrency: job.salaryCurrency,
      requirements: job.requirements,
      requiredSkills: job.requiredSkills,
      preferredSkills: job.preferredSkills,
      benefits: job.benefits,
      department: job.department,
      submittedAt: new Date().toISOString(),
    };

    // If hiring manager publishes directly, create an auto-approved publish request for audit trail
    if (canPublishDirectly) {
      await prisma.jobPublishRequest.create({
        data: {
          jobId: job.id,
          requestedById: createdById,
          approvedById: createdById, // Self-approved
          status: "APPROVED",
          channels: ["WEBSITE"],
          jobSnapshot,
          approvalNotes: `Published directly by ${authUser.fullName}`,
        },
      });
    }
    // If submitForApproval is true (recruiter submitting for approval)
    else if (body.submitForApproval) {
      await prisma.jobPublishRequest.create({
        data: {
          jobId: job.id,
          requestedById: createdById,
          status: "PENDING",
          channels: ["WEBSITE"],
          jobSnapshot,
        },
      });

      await notifyJobApprovers(prisma, {
        companyId,
        excludeUserId: authUser.id,
        jobId: job.id,
        jobTitle: job.title,
        title: "New job pending approval",
        message: `"${job.title}" was submitted for approval by ${authUser.fullName}.`,
      });
    }

    // Invalidate jobs cache
    invalidateJobCaches(companyId).catch(() => {});
    refreshCareersSite(job.id);

    // Invalidate career jobs cache when a job is published
    if (canPublishDirectly) {
      cacheDelete(CACHE_KEYS.careerJobs(companyId), "career:jobs:all").catch(() => {});
    }

    if (job.status === "ACTIVE") {
      after(() => notifyJobAlerts(job.id).catch((err) => console.error("Job alerts failed:", err)));
    }

    return NextResponse.json({ success: true, data: job });
  } catch (error) {
    console.error("Error creating job:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create job" },
      { status: 500 }
    );
  }
}
