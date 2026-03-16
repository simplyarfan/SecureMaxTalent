import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";
import { notifyApplicationWithdrawn } from "@/lib/notifications";

// Predefined withdrawal reasons
const WITHDRAWAL_REASONS = [
  "Accepted another offer",
  "Salary/compensation not meeting expectations",
  "Role not a good fit for my career goals",
  "Personal/family circumstances",
  "Relocation issues",
  "Timeline doesn't work for me",
  "Found a better opportunity",
  "Other",
];

// GET - Get available withdrawal reasons
export async function GET() {
  return NextResponse.json({
    success: true,
    data: {
      reasons: WITHDRAWAL_REASONS,
    },
  });
}

// POST /api/portal/applications/[applicationId]/withdraw - Withdraw an application
export async function POST(
  request: Request,
  { params }: { params: Promise<{ applicationId: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const { applicationId } = await params;

    // Parse body for reason
    let reason: string | undefined;
    let reasonDetail: string | undefined;
    try {
      const body = await request.json();
      reason = body.reason;
      reasonDetail = body.reasonDetail; // For "Other" option
    } catch {
      // No body or invalid JSON
    }

    // Require a reason
    if (!reason) {
      return NextResponse.json(
        { success: false, error: "A reason for withdrawal is required" },
        { status: 400 }
      );
    }

    // If "Other" is selected, require detail
    if (reason === "Other" && !reasonDetail) {
      return NextResponse.json(
        { success: false, error: "Please provide details for your withdrawal reason" },
        { status: 400 }
      );
    }

    // Find application and verify ownership through candidate->account relationship
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        candidate: {
          select: {
            id: true,
            accountId: true,
            fullName: true,
            email: true,
          },
        },
        job: {
          select: {
            id: true,
            title: true,
            companyId: true,
            company: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Verify the candidate belongs to this user
    if (!application.candidate || application.candidate.accountId !== session.accountId) {
      return NextResponse.json(
        { success: false, error: "Not authorized to withdraw this application" },
        { status: 403 }
      );
    }

    // Check if application can be withdrawn
    const nonWithdrawableStatuses = ["WITHDRAWN", "HIRED", "REJECTED", "HIRED_ELSEWHERE"];
    if (nonWithdrawableStatuses.includes(application.status)) {
      return NextResponse.json(
        {
          success: false,
          error: `Cannot withdraw application with status: ${application.status}`,
        },
        { status: 400 }
      );
    }

    const finalReason = reason === "Other" ? reasonDetail : reason;

    // Update application status to WITHDRAWN, storing what stage they withdrew from
    const updatedApplication = await prisma.application.update({
      where: { id: applicationId },
      data: {
        status: "WITHDRAWN",
        withdrawnAtStage: application.status,
        withdrawnAt: new Date(),
        withdrawnReason: finalReason,
      },
      select: {
        id: true,
        status: true,
        job: {
          select: {
            id: true,
            title: true,
            company: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    // Auto-cancel all scheduled interviews for this application (NO email sent)
    const scheduledInterviews = await prisma.interview.findMany({
      where: {
        applicationId,
        status: "SCHEDULED",
      },
      select: { id: true },
    });

    if (scheduledInterviews.length > 0) {
      // Cancel all scheduled interviews
      await prisma.interview.updateMany({
        where: {
          applicationId,
          status: "SCHEDULED",
        },
        data: {
          status: "CANCELLED",
        },
      });

      // Create activity records for each cancelled interview
      await prisma.activity.createMany({
        data: scheduledInterviews.map((interview) => ({
          entityType: "interview",
          entityId: interview.id,
          action: "interview_cancelled",
          applicationId,
          metadata: {
            candidateName: application.candidate?.fullName ?? "Unknown",
            jobTitle: application.job.title,
            reason: "Application withdrawn - interview auto-cancelled",
            autoCancelled: true,
          },
        })),
      });

      console.log(
        `[Withdraw Application] Auto-cancelled ${scheduledInterviews.length} scheduled interview(s) for ${application.candidate?.fullName ?? "Unknown"}`
      );
    }

    // Create activity record
    await prisma.activity.create({
      data: {
        entityType: "application",
        entityId: applicationId,
        action: "application_withdrawn",
        applicationId,
        metadata: {
          reason: finalReason,
          reasonCategory: reason,
          withdrawnAt: new Date().toISOString(),
          withdrawnBy: "candidate",
        },
      },
    });

    // Create notification for webapp users - this MUST succeed
    try {
      await notifyApplicationWithdrawn({
        applicationId,
        candidateName: application.candidate.fullName,
        candidateEmail: application.candidate.email || undefined,
        jobId: application.job.id,
        jobTitle: application.job.title,
        reason: finalReason || reason,
        reasonCategory: reason,
      });
      console.log(`[Withdraw Application] Notification sent for ${application.candidate.fullName} withdrawing from ${application.job.title}`);
    } catch (notifError) {
      // Log but don't fail the request - withdrawal already happened
      console.error("[Withdraw Application] Failed to send notification:", notifError);
    }

    return NextResponse.json({
      success: true,
      data: updatedApplication,
      message: `Application for ${updatedApplication.job.title} has been withdrawn`,
    });
  } catch (error) {
    console.error("Error withdrawing application:", error);
    return NextResponse.json(
      { success: false, error: "Failed to withdraw application" },
      { status: 500 }
    );
  }
}
