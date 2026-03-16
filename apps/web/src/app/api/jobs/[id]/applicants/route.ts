import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { queueAIMatchScore } from "@/lib/background-jobs";
import {
  parsePaginationParams,
  calculateSkip,
  createPaginatedResponse,
} from "@/lib/pagination";
import { cacheAside, cacheDelete, CACHE_KEYS, CACHE_TTL } from "@/lib/redis";
import { getCurrentUser } from "@/lib/auth";
import type { ApplicationStatus, Prisma } from "@prisma/client";

// GET /api/jobs/[id]/applicants - Get all applicants for a job with pagination
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id: jobId } = await params;
    const { searchParams } = new URL(request.url);

    const job = await prisma.job.findFirst({
      where: { id: jobId, companyId: user.companyId },
      select: { id: true },
    });

    if (!job) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    // Parse pagination params
    const paginationParams = parsePaginationParams(searchParams);
    const { page, limit, sortOrder } = paginationParams;
    const skip = calculateSkip(page!, limit!);

    // Optional status filter
    const status = searchParams.get("status");

    const whereClause: Prisma.ApplicationWhereInput = {
      jobId,
      job: { companyId: user.companyId },
      ...(status && { status: status as ApplicationStatus }),
    };

    // Build cache key based on filters
    const cacheKey = `${CACHE_KEYS.jobApplicants(jobId)}:${status || "all"}:${page}:${limit}:${sortOrder}`;

    const result = await cacheAside(
      cacheKey,
      async () => {
        // Get total count and applications in parallel
        const [total, applications] = await Promise.all([
          prisma.application.count({ where: whereClause }),
          prisma.application.findMany({
            where: whereClause,
            select: {
              id: true,
              status: true,
              matchScore: true,
              source: true,
              createdAt: true,
              updatedAt: true,
              candidateId: true,
              guestApplicantId: true,
              candidate: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                  phone: true,
                  location: true,
                  currentTitle: true,
                  currentCompany: true,
                  experienceYears: true,
                  skills: true,
                  resumeUrl: true,
                  linkedinUrl: true,
                },
              },
              guestApplicant: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                  phone: true,
                  location: true,
                  linkedinUrl: true,
                  portfolioUrl: true,
                  parsedData: true,
                },
              },
              aiMatchScore: {
                select: {
                  overallScore: true,
                  overallLabel: true,
                  skillsScore: true,
                  experienceScore: true,
                  educationScore: true,
                  narrative: true,
                },
              },
              documents: {
                select: {
                  id: true,
                  fileName: true,
                  documentType: true,
                  downloadUrl: true,
                  webUrl: true,
                },
                where: {
                  documentType: "CV",
                },
                take: 1,
              },
            },
            orderBy: { createdAt: sortOrder },
            skip,
            take: limit,
          }),
        ]);

        // Get counts of other applications per applicant (excluding current job)
        const otherAppCounts: Record<string, number> = {};
        const candidateIds = Array.from(
          new Set(
            applications
              .map((app) => app.candidateId)
              .filter((id): id is string => Boolean(id))
          )
        );
        const guestApplicantIds = Array.from(
          new Set(
            applications
              .map((app) => app.guestApplicantId)
              .filter((id): id is string => Boolean(id))
          )
        );

        if (candidateIds.length > 0 || guestApplicantIds.length > 0) {
          const [candidateGroups, guestGroups, candidateEmails, guestEmails] = await Promise.all([
            candidateIds.length > 0
              ? prisma.application.groupBy({
                  by: ["candidateId"],
                  where: {
                    jobId: { not: jobId },
                    job: { companyId: user.companyId },
                    candidateId: { in: candidateIds },
                  },
                  _count: true,
                })
              : Promise.resolve([]),
            guestApplicantIds.length > 0
              ? prisma.application.groupBy({
                  by: ["guestApplicantId"],
                  where: {
                    jobId: { not: jobId },
                    job: { companyId: user.companyId },
                    guestApplicantId: { in: guestApplicantIds },
                  },
                  _count: true,
                })
              : Promise.resolve([]),
            candidateIds.length > 0
              ? prisma.candidate.findMany({
                  where: { id: { in: candidateIds } },
                  select: { id: true, email: true },
                })
              : Promise.resolve([]),
            guestApplicantIds.length > 0
              ? prisma.guestApplicant.findMany({
                  where: { id: { in: guestApplicantIds } },
                  select: { id: true, email: true },
                })
              : Promise.resolve([]),
          ]);

          const candidateEmailById = new Map(candidateEmails.map((c) => [c.id, c.email]));
          const guestEmailById = new Map(guestEmails.map((g) => [g.id, g.email]));

          for (const group of candidateGroups) {
            if (!group.candidateId) continue;
            const email = candidateEmailById.get(group.candidateId);
            if (!email) continue;
            otherAppCounts[email] = (otherAppCounts[email] || 0) + group._count;
          }

          for (const group of guestGroups) {
            if (!group.guestApplicantId) continue;
            const email = guestEmailById.get(group.guestApplicantId);
            if (!email) continue;
            otherAppCounts[email] = (otherAppCounts[email] || 0) + group._count;
          }
        }

        // Transform applications to normalize candidate/guest data
        // New guest applications create Candidate records, but old ones may still
        // have only guestApplicantId. Handle both gracefully.
        const normalizedApplications = applications.map((app) => {
          const isLegacyGuest = !app.candidateId && !!app.guestApplicantId;
          const applicantData = isLegacyGuest ? app.guestApplicant : app.candidate;
          const email = applicantData?.email || "";
          const otherApplicationsCount = otherAppCounts[email] || 0;

          // For legacy guests, extract fields from parsedData JSON
          const guestParsedData = isLegacyGuest
            ? (app.guestApplicant?.parsedData as Record<string, unknown> | null)
            : null;

          return {
            ...app,
            isGuest: isLegacyGuest,
            otherApplicationsCount,
            // Normalize applicant info for consistent frontend access
            applicant: applicantData ? {
              id: applicantData.id,
              fullName: applicantData.fullName,
              email: applicantData.email,
              phone: applicantData.phone || null,
              location: isLegacyGuest
                ? (app.guestApplicant?.location || null)
                : (app.candidate?.location || null),
              currentTitle: isLegacyGuest
                ? ((guestParsedData?.currentTitle as string) || null)
                : (app.candidate?.currentTitle || null),
              currentCompany: isLegacyGuest
                ? ((guestParsedData?.currentCompany as string) || null)
                : (app.candidate?.currentCompany || null),
              linkedinUrl: applicantData.linkedinUrl || null,
              resumeUrl: isLegacyGuest
                ? (app.documents?.[0]?.downloadUrl || app.documents?.[0]?.webUrl || null)
                : (app.candidate?.resumeUrl || null),
            } : null,
          };
        });

        return { applications: normalizedApplications, total };
      },
      CACHE_TTL.MEDIUM // 5 minutes
    );

    // Return paginated response
    const response = createPaginatedResponse(result.applications, result.total, paginationParams);
    return NextResponse.json({ success: true, ...response });
  } catch (error) {
    console.error("Error fetching applicants:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch applicants" },
      { status: 500 }
    );
  }
}

// POST /api/jobs/[id]/applicants - Add an existing candidate to a job pipeline
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id: jobId } = await params;
    const body = await request.json();

    const { candidateId, source } = body;

    if (!candidateId) {
      return NextResponse.json(
        { success: false, error: "Candidate ID is required" },
        { status: 400 }
      );
    }

    // Check if job exists
    const job = await prisma.job.findFirst({
      where: { id: jobId, companyId: user.companyId },
    });

    if (!job) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    // Check if candidate exists
    const candidate = await prisma.candidate.findFirst({
      where: { id: candidateId, companyId: user.companyId },
    });

    if (!candidate) {
      return NextResponse.json(
        { success: false, error: "Candidate not found" },
        { status: 404 }
      );
    }

    // Check if application already exists
    const existingApplication = await prisma.application.findFirst({
      where: {
        jobId,
        candidateId,
      },
    });

    if (existingApplication) {
      return NextResponse.json(
        { success: false, error: "Candidate has already applied to this job" },
        { status: 400 }
      );
    }

    // Create the application
    const application = await prisma.application.create({
      data: {
        jobId,
        candidateId,
        status: "NEW",
        source: source || "Direct Add",
        addedById: user.id, // Track who added this application
      },
      include: {
        candidate: true,
      },
    });

    // Create activity log
    await prisma.activity.create({
      data: {
        entityType: "application",
        entityId: application.id,
        action: "candidate_added",
        applicationId: application.id,
        userId: user.id,
        metadata: {
          source: source || "Direct Add",
          addedBy: user.fullName,
        },
      },
    });

    // Queue AI match score calculation for background processing
    queueAIMatchScore(application.id).catch((err) =>
      console.error("[AI Match] Failed to queue:", err)
    );

    // Invalidate applicants cache for this job
    cacheDelete(CACHE_KEYS.jobApplicants(jobId)).catch(() => {});

    return NextResponse.json({ success: true, data: application });
  } catch (error) {
    console.error("Error adding candidate to job:", error);
    return NextResponse.json(
      { success: false, error: "Failed to add candidate to job" },
      { status: 500 }
    );
  }
}
