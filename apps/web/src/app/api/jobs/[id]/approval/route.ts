import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// GET /api/jobs/[id]/approval - Get approval status for a job with comments
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const publishRequest = await prisma.jobPublishRequest.findFirst({
      where: { jobId: id },
      orderBy: { createdAt: "desc" },
      include: {
        requestedBy: {
          select: { id: true, fullName: true, avatarUrl: true, role: true },
        },
        approvedBy: {
          select: { id: true, fullName: true, avatarUrl: true, role: true },
        },
        comments: {
          include: {
            user: {
              select: { id: true, fullName: true, avatarUrl: true, role: true },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return NextResponse.json({ success: true, data: publishRequest });
  } catch (error) {
    console.error("Error fetching approval status:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch approval status" },
      { status: 500 }
    );
  }
}

// POST /api/jobs/[id]/approval - Submit for approval, approve, reject, request info, provide info, or publish directly
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    // action: "submit" | "publish" | "approve" | "reject" | "request_info" | "provide_info" | "resubmit"
    const { action, notes, comment } = body;

    const job = await prisma.job.findUnique({
      where: { id },
      include: { createdBy: true },
    });

    if (!job) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404 }
      );
    }

    const company = await prisma.company.findFirst();
    if (!company) {
      return NextResponse.json(
        { success: false, error: "No company found" },
        { status: 400 }
      );
    }

    // Helper to create job snapshot for audit trail
    const createJobSnapshot = () => ({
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
    });

    // Helper to get or create pending request
    const getOrCreatePendingRequest = async (requestedById: string) => {
      let pendingRequest = await prisma.jobPublishRequest.findFirst({
        where: {
          jobId: id,
          status: { in: ["PENDING", "MORE_INFO_REQUESTED", "REVISION_SUBMITTED"] },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!pendingRequest) {
        pendingRequest = await prisma.jobPublishRequest.create({
          data: {
            jobId: id,
            requestedById,
            status: "PENDING",
            channels: ["WEBSITE"],
            jobSnapshot: createJobSnapshot(),
          },
        });
      }

      return pendingRequest;
    };

    if (action === "submit") {
      // Recruiter submitting for approval
      const recruiter = await prisma.user.findFirst({
        where: { companyId: company.id, role: "RECRUITER" },
      });

      if (!recruiter) {
        return NextResponse.json(
          { success: false, error: "No recruiter found" },
          { status: 400 }
        );
      }

      // Create or get publish request
      const publishRequest = await getOrCreatePendingRequest(recruiter.id);

      // Add initial comment if provided
      if (comment) {
        await prisma.jobApprovalComment.create({
          data: {
            publishRequestId: publishRequest.id,
            userId: recruiter.id,
            content: comment,
            actionType: "submit",
          },
        });
      }

      // Notify hiring manager
      const hiringManager = await prisma.user.findFirst({
        where: { companyId: company.id, role: "HIRING_MANAGER" },
      });

      if (hiringManager) {
        await prisma.notification.create({
          data: {
            userId: hiringManager.id,
            type: "SYSTEM",
            title: "New Job Pending Approval",
            message: `"${job.title}" has been submitted for your approval.`,
            actionUrl: `/dashboard/jobs/${id}`,
            metadata: { jobId: id },
          },
        });
      }

      return NextResponse.json({ success: true, data: publishRequest });
    }

    if (action === "publish") {
      // Hiring manager directly publishing a draft job
      const authUser = await getCurrentUser();

      if (!authUser) {
        return NextResponse.json(
          { success: false, error: "Unauthorized" },
          { status: 401 }
        );
      }

      // Only hiring managers can publish directly
      if (authUser.role !== "HIRING_MANAGER") {
        return NextResponse.json(
          { success: false, error: "Only hiring managers can publish jobs directly" },
          { status: 403 }
        );
      }

      // Update job status to ACTIVE and visibility to PUBLIC
      const updatedJob = await prisma.job.update({
        where: { id },
        data: {
          status: "ACTIVE",
          visibility: "PUBLIC",
          publishedAt: new Date(),
        },
      });

      // Create an auto-approved publish request for audit trail
      const publishRequest = await prisma.jobPublishRequest.create({
        data: {
          jobId: id,
          requestedById: authUser.id,
          approvedById: authUser.id, // Self-approved
          status: "APPROVED",
          channels: ["WEBSITE"],
          jobSnapshot: createJobSnapshot(),
          approvalNotes: "Published directly by hiring manager",
        },
      });

      return NextResponse.json({
        success: true,
        data: { job: updatedJob, publishRequest }
      });
    }

    if (action === "request_info") {
      // Hiring manager requesting more info
      const hiringManager = await prisma.user.findFirst({
        where: { companyId: company.id, role: "HIRING_MANAGER" },
      });

      if (!hiringManager) {
        return NextResponse.json(
          { success: false, error: "No hiring manager found" },
          { status: 400 }
        );
      }

      // Find pending publish request
      const pendingRequest = await prisma.jobPublishRequest.findFirst({
        where: {
          jobId: id,
          status: { in: ["PENDING", "REVISION_SUBMITTED"] },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!pendingRequest) {
        return NextResponse.json(
          { success: false, error: "No pending approval request found" },
          { status: 400 }
        );
      }

      // Update status and add comment
      const updatedRequest = await prisma.jobPublishRequest.update({
        where: { id: pendingRequest.id },
        data: { status: "MORE_INFO_REQUESTED" },
      });

      if (comment) {
        await prisma.jobApprovalComment.create({
          data: {
            publishRequestId: pendingRequest.id,
            userId: hiringManager.id,
            content: comment,
            actionType: "request_info",
          },
        });
      }

      // Notify recruiter
      await prisma.notification.create({
        data: {
          userId: job.createdById,
          type: "SYSTEM",
          title: "More Information Requested",
          message: `The hiring manager has requested more information about "${job.title}".`,
          actionUrl: `/dashboard/jobs/${id}`,
          metadata: { jobId: id },
        },
      });

      return NextResponse.json({ success: true, data: updatedRequest });
    }

    if (action === "provide_info" || action === "resubmit") {
      // Recruiter providing additional info
      const recruiter = await prisma.user.findFirst({
        where: { companyId: company.id, role: "RECRUITER" },
      });

      if (!recruiter) {
        return NextResponse.json(
          { success: false, error: "No recruiter found" },
          { status: 400 }
        );
      }

      // Find request that needs info
      const pendingRequest = await prisma.jobPublishRequest.findFirst({
        where: {
          jobId: id,
          status: { in: ["MORE_INFO_REQUESTED", "REJECTED"] },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!pendingRequest) {
        return NextResponse.json(
          { success: false, error: "No request awaiting information found" },
          { status: 400 }
        );
      }

      // Update status to revision submitted
      const updatedRequest = await prisma.jobPublishRequest.update({
        where: { id: pendingRequest.id },
        data: { status: "REVISION_SUBMITTED" },
      });

      if (comment) {
        await prisma.jobApprovalComment.create({
          data: {
            publishRequestId: pendingRequest.id,
            userId: recruiter.id,
            content: comment,
            actionType: "provide_info",
          },
        });
      }

      // Notify hiring manager
      const hiringManager = await prisma.user.findFirst({
        where: { companyId: company.id, role: "HIRING_MANAGER" },
      });

      if (hiringManager) {
        await prisma.notification.create({
          data: {
            userId: hiringManager.id,
            type: "SYSTEM",
            title: "Job Revision Submitted",
            message: `Additional information has been provided for "${job.title}".`,
            actionUrl: `/dashboard/jobs/${id}`,
            metadata: { jobId: id },
          },
        });
      }

      return NextResponse.json({ success: true, data: updatedRequest });
    }

    if (action === "approve") {
      // Hiring manager approving
      const hiringManager = await prisma.user.findFirst({
        where: { companyId: company.id, role: "HIRING_MANAGER" },
      });

      if (!hiringManager) {
        return NextResponse.json(
          { success: false, error: "No hiring manager found" },
          { status: 400 }
        );
      }

      // Find pending publish request
      const pendingRequest = await prisma.jobPublishRequest.findFirst({
        where: {
          jobId: id,
          status: { in: ["PENDING", "REVISION_SUBMITTED"] },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!pendingRequest) {
        return NextResponse.json(
          { success: false, error: "No pending approval request found" },
          { status: 400 }
        );
      }

      // Update publish request
      const updatedRequest = await prisma.jobPublishRequest.update({
        where: { id: pendingRequest.id },
        data: {
          status: "APPROVED",
          approvedById: hiringManager.id,
          approvalNotes: notes || null,
        },
      });

      if (comment) {
        await prisma.jobApprovalComment.create({
          data: {
            publishRequestId: pendingRequest.id,
            userId: hiringManager.id,
            content: comment,
            actionType: "approval_note",
          },
        });
      }

      // Update job status to ACTIVE and visibility to PUBLIC
      await prisma.job.update({
        where: { id },
        data: {
          status: "ACTIVE",
          visibility: "PUBLIC",
          publishedAt: new Date(),
        },
      });

      // Notify the recruiter
      await prisma.notification.create({
        data: {
          userId: job.createdById,
          type: "PUBLISH_APPROVED",
          title: "Job Approved",
          message: `Your job "${job.title}" has been approved and is now live.`,
          actionUrl: `/dashboard/jobs/${id}`,
          metadata: { jobId: id, notes },
        },
      });

      return NextResponse.json({ success: true, data: updatedRequest });
    }

    if (action === "reject") {
      // Hiring manager rejecting
      const hiringManager = await prisma.user.findFirst({
        where: { companyId: company.id, role: "HIRING_MANAGER" },
      });

      if (!hiringManager) {
        return NextResponse.json(
          { success: false, error: "No hiring manager found" },
          { status: 400 }
        );
      }

      // Find pending publish request
      const pendingRequest = await prisma.jobPublishRequest.findFirst({
        where: {
          jobId: id,
          status: { in: ["PENDING", "REVISION_SUBMITTED"] },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!pendingRequest) {
        return NextResponse.json(
          { success: false, error: "No pending approval request found" },
          { status: 400 }
        );
      }

      // Update publish request
      const updatedRequest = await prisma.jobPublishRequest.update({
        where: { id: pendingRequest.id },
        data: {
          status: "REJECTED",
          approvedById: hiringManager.id,
          approvalNotes: notes || null,
        },
      });

      if (comment) {
        await prisma.jobApprovalComment.create({
          data: {
            publishRequestId: pendingRequest.id,
            userId: hiringManager.id,
            content: comment,
            actionType: "rejection_note",
          },
        });
      }

      // Notify the recruiter
      await prisma.notification.create({
        data: {
          userId: job.createdById,
          type: "PUBLISH_REJECTED",
          title: "Job Rejected",
          message: `Your job "${job.title}" has been rejected.${notes ? ` Reason: ${notes}` : ""}`,
          actionUrl: `/dashboard/jobs/${id}`,
          metadata: { jobId: id, notes },
        },
      });

      return NextResponse.json({ success: true, data: updatedRequest });
    }

    return NextResponse.json(
      { success: false, error: "Invalid action" },
      { status: 400 }
    );
  } catch (error) {
    console.error("Error processing approval:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process approval" },
      { status: 500 }
    );
  }
}
