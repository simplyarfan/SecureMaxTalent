import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  notifyJobPublished,
  notifyJobClosed,
  getCompanyRecruitersAndManagers,
} from "@/lib/notifications";
import { cacheAside, cacheDelete, invalidateJobCaches, CACHE_KEYS, CACHE_TTL } from "@/lib/redis";
import { canApproveJobs } from "@/lib/job-approvals";
import { STAGE_CHANGE_ACTION_PREFIX, stageEnteredAt } from "@/lib/stage-targets";
import { notifyJobAlerts } from "@/lib/job-alerts";

// GET /api/jobs/[id] - Get job details
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    const jobData = await cacheAside(
      CACHE_KEYS.job(id),
      async () => {
        const job = await prisma.job.findUnique({
          where: { id },
          include: {
            createdBy: {
              select: { id: true, fullName: true, avatarUrl: true },
            },
            applications: {
              select: {
                id: true,
                jobId: true,
                candidateId: true,
                guestApplicantId: true,
                status: true,
                source: true,
                createdAt: true,
                updatedAt: true,
                // Latest stage change, so the board can show time in stage
                activities: {
                  where: { action: { startsWith: STAGE_CHANGE_ACTION_PREFIX } },
                  orderBy: { createdAt: "desc" },
                  take: 1,
                  select: { createdAt: true },
                },
                candidate: {
                  select: {
                    id: true,
                    fullName: true,
                    email: true,
                    phone: true,
                    location: true,
                    currentTitle: true,
                    currentCompany: true,
                    linkedinUrl: true,
                    resumeUrl: true,
                    accountId: true,
                  },
                },
                guestApplicant: {
                  select: {
                    id: true,
                    fullName: true,
                    email: true,
                    phone: true,
                    linkedinUrl: true,
                    cvFileName: true,
                  },
                },
                aiMatchScore: {
                  select: { overallScore: true, overallLabel: true },
                },
                interviews: {
                  select: {
                    id: true,
                    scheduledAt: true,
                    status: true,
                    type: true,
                  },
                },
              },
              orderBy: { createdAt: "desc" },
            },
          },
        });

        if (!job) {
          return null;
        }

        // Calculate pipeline
        const pipeline = {
          new: job.applications.filter((a) => a.status === "NEW").length,
          screening: job.applications.filter((a) => a.status === "SCREENING").length,
          interview: job.applications.filter((a) => a.status === "INTERVIEW").length,
          offer: job.applications.filter((a) => a.status === "OFFER").length,
          hired: job.applications.filter((a) => a.status === "HIRED").length,
          rejected: job.applications.filter((a) => a.status === "REJECTED").length,
          withdrawn: job.applications.filter((a) => a.status === "WITHDRAWN").length,
        };

        // Normalize applications to include isGuest flag and unified applicant data
        const normalizedApplications = job.applications.map(({ activities, ...app }) => {
          const isGuest = !app.candidateId && !!app.guestApplicantId;
          const applicantData = isGuest ? app.guestApplicant : app.candidate;

          return {
            ...app,
            isGuest,
            stageEnteredAt: stageEnteredAt(app.createdAt, activities[0]?.createdAt),
            // Registered means the applicant has a careers portal account.
            isRegistered: !isGuest && !!app.candidate?.accountId,
            // Keep candidate for backwards compatibility but also add unified applicant
            candidate: isGuest
              ? {
                  id: app.guestApplicant?.id || "",
                  fullName: app.guestApplicant?.fullName || "Unknown",
                  email: app.guestApplicant?.email || "",
                  phone: app.guestApplicant?.phone || null,
                  location: null,
                  currentTitle: null,
                  currentCompany: null,
                  linkedinUrl: app.guestApplicant?.linkedinUrl || null,
                }
              : app.candidate,
          };
        });

        return {
          ...job,
          applications: normalizedApplications,
          pipeline,
          totalApplications: job.applications.length,
        };
      },
      CACHE_TTL.MEDIUM // 5 minutes
    );

    if (!jobData) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    // Verify company isolation
    if (jobData.companyId !== authUser.companyId) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: jobData,
    });
  } catch (error) {
    console.error("Error fetching job:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch job" },
      { status: 500 }
    );
  }
}

// PATCH /api/jobs/[id] - Update job
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;
    const body = await request.json();

    // Get the current job status before update
    const existingJob = await prisma.job.findUnique({
      where: { id },
      select: { status: true, title: true, companyId: true },
    });

    if (!existingJob) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    // Verify company isolation
    if (existingJob.companyId !== authUser.companyId) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    const previousStatus = existingJob.status;

    // A draft only goes live through approval. Admins and hiring managers can
    // publish; everyone else has to send it for approval instead.
    if (previousStatus === "DRAFT" && body.status && body.status !== "DRAFT" && !canApproveJobs(authUser.role)) {
      return NextResponse.json(
        { success: false, error: "Send this job for approval. An admin or hiring manager publishes it." },
        { status: 403 }
      );
    }

    const salaryMin = body.salaryMin === null || body.salaryMin === "" ? null : body.salaryMin;
    const salaryMax = body.salaryMax === null || body.salaryMax === "" ? null : body.salaryMax;
    if (typeof salaryMin === "number" && typeof salaryMax === "number" && salaryMin > salaryMax) {
      return NextResponse.json(
        { success: false, error: "The lowest salary can't be more than the highest" },
        { status: 400 }
      );
    }

    const job = await prisma.job.update({
      where: { id },
      data: {
        ...(body.title && { title: body.title }),
        ...(typeof body.description === "string" && { description: body.description }),
        ...(typeof body.location === "string" && { location: body.location }),
        ...(body.employmentType && { employmentType: body.employmentType }),
        ...(body.salaryMin !== undefined && { salaryMin }),
        ...(body.salaryMax !== undefined && { salaryMax }),
        ...(typeof body.salaryCurrency === "string" && body.salaryCurrency && { salaryCurrency: body.salaryCurrency }),
        ...(body.requirements && { requirements: body.requirements }),
        ...(body.requiredSkills && { requiredSkills: body.requiredSkills }),
        ...(body.preferredSkills && { preferredSkills: body.preferredSkills }),
        ...(body.benefits && { benefits: body.benefits }),
        ...(typeof body.department === "string" && { department: body.department }),
        ...(body.visibility && { visibility: body.visibility }),
        ...(body.status && {
          status: body.status,
          ...(body.status === "ACTIVE" && { publishedAt: new Date() }),
          ...(body.status === "ARCHIVED" && { closedAt: new Date() }),
        }),
      },
    });

    // Invalidate job caches (fire and forget)
    Promise.all([
      invalidateJobCaches(existingJob.companyId, id),
      cacheDelete(CACHE_KEYS.careerJobs(existingJob.companyId)),
      cacheDelete("career:jobs:all"),
    ]).catch(() => {});

    // Send notifications for status changes
    if (body.status && body.status !== previousStatus) {
      getCompanyRecruitersAndManagers(existingJob.companyId)
        .then((userIds) => {
          const notifyUserIds = userIds.filter((uid) => uid !== authUser.id);

          if (body.status === "ACTIVE" && previousStatus !== "ACTIVE") {
            notifyJobAlerts(id).catch((err) => console.error("Job alerts failed:", err));
            notifyJobPublished({
              jobId: id,
              jobTitle: job.title,
              publishedByName: authUser.fullName,
              notifyUserIds,
            });
          } else if (body.status === "ARCHIVED" && previousStatus !== "ARCHIVED") {
            notifyJobClosed({
              jobId: id,
              jobTitle: job.title,
              closedByName: authUser.fullName,
              notifyUserIds,
            });
          }
        })
        .catch((err) => console.error("Failed to send job notifications:", err));
    }

    return NextResponse.json({ success: true, data: job });
  } catch (error) {
    console.error("Error updating job:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update job" },
      { status: 500 }
    );
  }
}

// DELETE /api/jobs/[id] - Delete a job (only DRAFT or jobs in approval stages can be deleted)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    // First check if the job exists
    const job = await prisma.job.findUnique({
      where: { id },
      select: { status: true, title: true, companyId: true },
    });

    if (!job) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    // Verify company isolation
    if (job.companyId !== authUser.companyId) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    // Check if job has a pending approval request
    const approvalRequest = await prisma.jobPublishRequest.findFirst({
      where: {
        jobId: id,
        status: { in: ["PENDING", "MORE_INFO_REQUESTED", "REVISION_SUBMITTED"] },
      },
    });

    // Only allow deleting:
    // - DRAFT jobs
    // - Jobs with pending approval requests (any status with active approval)
    // Note: Cannot delete ACTIVE, PAUSED, or ARCHIVED (need to keep applicant data)
    const canDelete =
      job.status === "DRAFT" ||
      approvalRequest !== null;

    if (!canDelete) {
      return NextResponse.json(
        {
          success: false,
          error: "Cannot delete active, paused, or closed jobs. Only draft or jobs awaiting approval can be deleted.",
        },
        { status: 400 }
      );
    }

    // Delete in correct order to handle foreign key constraints
    // 1. Delete approval comments first
    await prisma.jobApprovalComment.deleteMany({
      where: {
        publishRequest: {
          jobId: id,
        },
      },
    });

    // 2. Delete publish requests
    await prisma.jobPublishRequest.deleteMany({
      where: { jobId: id },
    });

    // 3. Delete related applications
    await prisma.application.deleteMany({
      where: { jobId: id },
    });

    // 4. Delete the job
    await prisma.job.delete({
      where: { id },
    });

    // Invalidate job caches (fire and forget)
    Promise.all([
      invalidateJobCaches(job.companyId, id),
      cacheDelete(CACHE_KEYS.careerJobs(job.companyId)),
      cacheDelete("career:jobs:all"),
    ]).catch(() => {});

    return NextResponse.json({
      success: true,
      message: `Job "${job.title}" deleted successfully`,
    });
  } catch (error) {
    console.error("Error deleting job:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete job" },
      { status: 500 }
    );
  }
}
