import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/db";
import { queueAIMatchScore } from "@/lib/background-jobs";
import {
  parsePaginationParams,
  calculateSkip,
  createPaginatedResponse,
} from "@/lib/pagination";
import { cacheAside, cacheDelete, CACHE_KEYS, CACHE_TTL } from "@/lib/redis";

// GET /api/jobs/[id]/applicants - Get all applicants for a job with pagination
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: jobId } = await params;
    const { searchParams } = new URL(request.url);

    // Parse pagination params
    const paginationParams = parsePaginationParams(searchParams);
    const { page, limit, sortOrder } = paginationParams;
    const skip = calculateSkip(page!, limit!);

    // Optional status filter
    const status = searchParams.get("status");

    const whereClause = {
      jobId,
      ...(status && { status: status as any }),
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

        // Collect all unique emails to find other applications
        const emailsToCheck = applications
          .map((app) => {
            const isGuest = !app.candidateId && !!app.guestApplicantId;
            return isGuest ? app.guestApplicant?.email : app.candidate?.email;
          })
          .filter((email): email is string => !!email);

        // Get counts of other applications per email (excluding current job)
        const otherAppCounts: Record<string, number> = {};
        if (emailsToCheck.length > 0) {
          const otherApps = await prisma.application.groupBy({
            by: ["candidateId", "guestApplicantId"],
            where: {
              jobId: { not: jobId },
              OR: [
                { candidate: { email: { in: emailsToCheck } } },
                { guestApplicant: { email: { in: emailsToCheck } } },
              ],
            },
            _count: true,
          });

          // Map back to emails by looking up each group
          for (const group of otherApps) {
            let email: string | undefined;
            if (group.candidateId) {
              const candidate = await prisma.candidate.findUnique({
                where: { id: group.candidateId },
                select: { email: true },
              });
              email = candidate?.email;
            } else if (group.guestApplicantId) {
              const guest = await prisma.guestApplicant.findUnique({
                where: { id: group.guestApplicantId },
                select: { email: true },
              });
              email = guest?.email;
            }
            if (email) {
              otherAppCounts[email] = (otherAppCounts[email] || 0) + group._count;
            }
          }
        }

        // Transform applications to normalize candidate/guest data
        const normalizedApplications = applications.map((app) => {
          const isGuest = !app.candidateId && !!app.guestApplicantId;
          const applicantData = isGuest ? app.guestApplicant : app.candidate;
          const email = applicantData?.email || "";
          const otherApplicationsCount = otherAppCounts[email] || 0;

          return {
            ...app,
            isGuest,
            otherApplicationsCount,
            // Normalize applicant info for consistent frontend access
            applicant: applicantData ? {
              id: applicantData.id,
              fullName: applicantData.fullName,
              email: applicantData.email,
              phone: applicantData.phone || null,
              location: isGuest
                ? (app.guestApplicant?.location || null)
                : (app.candidate?.location || null),
              currentTitle: isGuest
                ? ((app.guestApplicant?.parsedData as Record<string, unknown>)?.currentTitle as string || null)
                : (app.candidate?.currentTitle || null),
              currentCompany: isGuest
                ? ((app.guestApplicant?.parsedData as Record<string, unknown>)?.currentCompany as string || null)
                : (app.candidate?.currentCompany || null),
              linkedinUrl: applicantData.linkedinUrl || null,
              resumeUrl: isGuest
                ? (app.documents?.[0]?.downloadUrl || app.documents?.[0]?.webUrl || null)
                : (app.candidate?.resumeUrl || null),
            } : null,
          };
        });

        return { applications: normalizedApplications, total };
      },
      CACHE_TTL.TINY // 30 seconds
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
    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    // Check if candidate exists
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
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

    // Get current user from cookie (for recruiter-added applications)
    const cookieStore = await cookies();
    const demoUserId = cookieStore.get("demo_user_id")?.value;

    let addedById: string | null = null;
    if (demoUserId) {
      const currentUser = await prisma.user.findUnique({
        where: { id: demoUserId },
        select: { id: true },
      });
      if (currentUser) {
        addedById = currentUser.id;
      }
    }

    // Create the application
    const application = await prisma.application.create({
      data: {
        jobId,
        candidateId,
        status: "NEW",
        source: source || "Direct Add",
        addedById, // Track who added this application
      },
      include: {
        candidate: true,
      },
    });

    // Create activity log
    const user = addedById ? await prisma.user.findUnique({ where: { id: addedById } }) : await prisma.user.findFirst();
    if (user) {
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
    }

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
