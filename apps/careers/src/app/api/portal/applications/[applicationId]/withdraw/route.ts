import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";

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

    // Find application and verify ownership through candidate->account relationship
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        candidate: {
          select: {
            id: true,
            accountId: true,
            fullName: true,
          },
        },
        job: {
          select: {
            id: true,
            title: true,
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

    // Parse optional reason from body
    let reason: string | undefined;
    try {
      const body = await request.json();
      reason = body.reason;
    } catch {
      // No body or invalid JSON, that's fine
    }

    // Update application status to WITHDRAWN
    const updatedApplication = await prisma.application.update({
      where: { id: applicationId },
      data: {
        status: "WITHDRAWN",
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

    // Log the withdrawal in activity if reason was provided
    if (reason) {
      await prisma.activity.create({
        data: {
          entityType: "application",
          entityId: applicationId,
          action: "application_withdrawn",
          applicationId,
          metadata: {
            reason,
            withdrawnAt: new Date().toISOString(),
          },
        },
      });
    }

    // Create activity record (optional - if you have an activity model)
    // await prisma.activity.create({
    //   data: {
    //     type: "APPLICATION_WITHDRAWN",
    //     description: `${application.candidate.fullName} withdrew application for ${application.job.title}`,
    //     applicationId,
    //     candidateId: application.candidateId,
    //     companyId: application.job.company.id,
    //   },
    // });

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
