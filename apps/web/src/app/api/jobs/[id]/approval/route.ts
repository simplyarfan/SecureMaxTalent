import { NextResponse, after } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cacheDelete, invalidateJobCaches, CACHE_KEYS } from "@/lib/redis";
import { canApproveJobs, notifyJobApprovers } from "@/lib/job-approvals";
import { notifyJobAlerts } from "@/lib/job-alerts";
import { refreshCareersSite } from "@/lib/careers-refresh";
import type { Job, Prisma } from "@prisma/client";

type RouteParams = { params: Promise<{ id: string }> };

type ApprovalAction =
  | "submit"
  | "publish"
  | "approve"
  | "reject"
  | "request_info"
  | "provide_info"
  | "resubmit";

const APPROVER_ACTIONS: ApprovalAction[] = ["publish", "approve", "reject", "request_info"];
const ALL_ACTIONS: ApprovalAction[] = [...APPROVER_ACTIONS, "submit", "provide_info", "resubmit"];
const MAX_COMMENT_LENGTH = 2000;

const OPEN_STATUSES = ["PENDING", "MORE_INFO_REQUESTED", "REVISION_SUBMITTED"] as const;
const AWAITING_REVIEW = ["PENDING", "REVISION_SUBMITTED"] as const;
const AWAITING_RECRUITER = ["MORE_INFO_REQUESTED", "REJECTED"] as const;

function error(message: string, status: number) {
  return NextResponse.json({ success: false, error: message }, { status });
}

function jobSnapshot(job: Job): Prisma.InputJsonValue {
  return {
    title: job.title,
    description: job.description,
    location: job.location,
    employmentType: job.employmentType,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryCurrency: job.salaryCurrency,
    requirements: job.requirements,
    requiredSkills: job.requiredSkills || [],
    preferredSkills: job.preferredSkills || [],
    benefits: job.benefits,
    department: job.department,
    submittedAt: new Date().toISOString(),
  };
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim().slice(0, MAX_COMMENT_LENGTH);
  return text || null;
}

// GET /api/jobs/[id]/approval - Latest approval request for a job, with comments
export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return error("Unauthorized", 401);

    const { id } = await params;
    const job = await prisma.job.findFirst({
      where: { id, companyId: user.companyId },
      select: { id: true },
    });
    if (!job) return error("Job not found", 404);

    const publishRequest = await prisma.jobPublishRequest.findFirst({
      where: { jobId: id },
      orderBy: { createdAt: "desc" },
      include: {
        requestedBy: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
        approvedBy: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
        comments: {
          include: { user: { select: { id: true, fullName: true, avatarUrl: true, role: true } } },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return NextResponse.json({ success: true, data: publishRequest });
  } catch (err) {
    console.error("Error fetching approval status:", err);
    return error("Failed to fetch approval status", 500);
  }
}

// POST /api/jobs/[id]/approval - Submit, publish, approve, reject, request or provide info
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return error("Unauthorized", 401);

    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as {
      action?: unknown;
      notes?: unknown;
      comment?: unknown;
    };
    const action = body.action as ApprovalAction;
    if (!ALL_ACTIONS.includes(action)) return error("Invalid action", 400);

    if (APPROVER_ACTIONS.includes(action) && !canApproveJobs(user.role)) {
      return error("Only admins and hiring managers can do this", 403);
    }

    const notes = cleanText(body.notes);
    const comment = cleanText(body.comment);

    const job = await prisma.job.findFirst({ where: { id, companyId: user.companyId } });
    if (!job) return error("Job not found", 404);

    const latestRequest = (statuses: readonly string[]) =>
      prisma.jobPublishRequest.findFirst({
        where: { jobId: id, status: { in: statuses as Prisma.EnumPublishStatusFilter["in"] } },
        orderBy: { createdAt: "desc" },
      });

    const invalidateCaches = (published: boolean) => {
      invalidateJobCaches(user.companyId, id).catch(() => {});
      if (published) {
        cacheDelete(CACHE_KEYS.careerJobs(user.companyId), "career:jobs:all").catch(() => {});
        refreshCareersSite(id);
      }
    };

    if (action === "submit") {
      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.jobPublishRequest.findFirst({
          where: { jobId: id, status: { in: [...OPEN_STATUSES] } },
          orderBy: { createdAt: "desc" },
        });
        const publishRequest =
          existing ??
          (await tx.jobPublishRequest.create({
            data: {
              jobId: id,
              requestedById: user.id,
              status: "PENDING",
              channels: ["WEBSITE"],
              jobSnapshot: jobSnapshot(job),
            },
          }));
        if (comment) {
          await tx.jobApprovalComment.create({
            data: { publishRequestId: publishRequest.id, userId: user.id, content: comment, actionType: "submit" },
          });
        }
        await notifyJobApprovers(tx, {
          companyId: user.companyId,
          excludeUserId: user.id,
          jobId: id,
          jobTitle: job.title,
          title: "New job pending approval",
          message: `"${job.title}" was submitted for approval by ${user.fullName}.`,
        });
        return publishRequest;
      });
      invalidateCaches(false);
      return NextResponse.json({ success: true, data: result });
    }

    if (action === "publish") {
      const result = await prisma.$transaction(async (tx) => {
        const updatedJob = await tx.job.update({
          where: { id },
          data: { status: "ACTIVE", visibility: "PUBLIC", publishedAt: job.publishedAt ?? new Date() },
        });
        const publishRequest = await tx.jobPublishRequest.create({
          data: {
            jobId: id,
            requestedById: user.id,
            approvedById: user.id,
            status: "APPROVED",
            channels: ["WEBSITE"],
            jobSnapshot: jobSnapshot(job),
            approvalNotes: `Published directly by ${user.fullName}`,
          },
        });
        return { job: updatedJob, publishRequest };
      });
      invalidateCaches(true);
      after(() => notifyJobAlerts(id).catch((err) => console.error("Job alerts failed:", err)));
      return NextResponse.json({ success: true, data: result });
    }

    if (action === "request_info" || action === "approve" || action === "reject") {
      const pendingRequest = await latestRequest(AWAITING_REVIEW);
      if (!pendingRequest) return error("No pending approval request found", 400);

      const result = await prisma.$transaction(async (tx) => {
        const status =
          action === "approve" ? "APPROVED" : action === "reject" ? "REJECTED" : "MORE_INFO_REQUESTED";
        const updated = await tx.jobPublishRequest.update({
          where: { id: pendingRequest.id },
          data:
            action === "request_info"
              ? { status }
              : { status, approvedById: user.id, approvalNotes: notes },
        });

        if (comment) {
          await tx.jobApprovalComment.create({
            data: {
              publishRequestId: pendingRequest.id,
              userId: user.id,
              content: comment,
              actionType:
                action === "approve" ? "approval_note" : action === "reject" ? "rejection_note" : "request_info",
            },
          });
        }

        if (action === "approve") {
          await tx.job.update({
            where: { id },
            data: { status: "ACTIVE", visibility: "PUBLIC", publishedAt: job.publishedAt ?? new Date() },
          });
        }

        // Tell whoever asked for approval (fall back to the job's creator).
        const recipientId = pendingRequest.requestedById || job.createdById;
        if (recipientId && recipientId !== user.id) {
          await tx.notification.create({
            data: {
              userId: recipientId,
              type:
                action === "approve" ? "PUBLISH_APPROVED" : action === "reject" ? "PUBLISH_REJECTED" : "SYSTEM",
              title:
                action === "approve"
                  ? "Job approved"
                  : action === "reject"
                    ? "Job not approved"
                    : "More information requested",
              message:
                action === "approve"
                  ? `"${job.title}" was approved by ${user.fullName} and is now live.`
                  : action === "reject"
                    ? `"${job.title}" was not approved by ${user.fullName}.${notes ? ` Reason: ${notes}` : ""}`
                    : `${user.fullName} asked for more information about "${job.title}".`,
              actionUrl: `/dashboard/jobs/${id}`,
              metadata: { jobId: id, notes },
            },
          });
        }
        return updated;
      });
      invalidateCaches(action === "approve");
      if (action === "approve") {
        after(() => notifyJobAlerts(id).catch((err) => console.error("Job alerts failed:", err)));
      }
      return NextResponse.json({ success: true, data: result });
    }

    // provide_info / resubmit: the recruiter answers a request for information or a rejection
    const awaiting = await latestRequest(AWAITING_RECRUITER);
    if (!awaiting) return error("No request awaiting information found", 400);

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.jobPublishRequest.update({
        where: { id: awaiting.id },
        data: { status: "REVISION_SUBMITTED", jobSnapshot: jobSnapshot(job) },
      });
      if (comment) {
        await tx.jobApprovalComment.create({
          data: { publishRequestId: awaiting.id, userId: user.id, content: comment, actionType: "provide_info" },
        });
      }
      await notifyJobApprovers(tx, {
        companyId: user.companyId,
        excludeUserId: user.id,
        jobId: id,
        jobTitle: job.title,
        title: "Job revision submitted",
        message: `${user.fullName} updated "${job.title}" for approval.`,
      });
      return updated;
    });
    invalidateCaches(false);
    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    console.error("Error processing approval:", err);
    return error("Failed to process approval", 500);
  }
}
