import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { invalidateCandidateLists } from "@/lib/redis";
import { deleteTeamsMeeting } from "@/lib/microsoft-graph";
import { removeInterviewFromCalendar } from "@/lib/interview-service";

// POST /api/applications/[id]/reject - Reject application (NO automatic email)
// This only updates the status. Sending rejection email is a SEPARATE action.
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

    const { id: applicationId } = await params;

    // Parse optional body for rejected stage tracking and reason
    let rejectedAtStage: string | undefined;
    let rejectedReason: string | undefined;
    try {
      const body = await request.json();
      rejectedAtStage = body.rejectedAtStage;
      rejectedReason = body.rejectedReason;
    } catch {
      // No body or invalid JSON - continue without
    }

    // Get application with both candidate and guestApplicant data
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        candidate: true,
        guestApplicant: true,
        job: {
          include: {
            company: true,
          },
        },
      },
    });

    if (!application || application.job.companyId !== user.companyId) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Don't allow re-rejecting an already rejected application
    if (application.status === "REJECTED") {
      return NextResponse.json(
        { success: false, error: "Application is already rejected" },
        { status: 400 }
      );
    }

    // Handle both registered candidates and guest applicants
    const isGuestApplicant = !application.candidate && !!application.guestApplicant;
    const applicantName = isGuestApplicant
      ? application.guestApplicant!.fullName
      : application.candidate?.fullName || "Candidate";

    // STEP 1: Update application status to REJECTED (NO email sent)
    const now = new Date();
    await prisma.application.update({
      where: { id: applicationId },
      data: {
        status: "REJECTED",
        rejectedAt: now,
        rejectedAtStage: rejectedAtStage || application.status,
        rejectedReason: rejectedReason, // Reason for rejection
        // Note: rejectionEmailSentAt is NOT set here - email is a separate action
      },
    });

    // STEP 2: Auto-cancel all scheduled interviews for this application (NO email sent)
    const scheduledInterviews = await prisma.interview.findMany({
      where: {
        applicationId,
        status: "SCHEDULED",
      },
      select: { id: true, interviewerId: true, meetingId: true, calendarEventId: true },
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
          userId: user.id,
          metadata: {
            candidateName: applicantName,
            jobTitle: application.job.title,
            reason: "Application rejected - interview auto-cancelled",
            autoCancelled: true,
          },
        })),
      });

      // Clear the interviewers' Teams meetings and Outlook events (best effort, no emails)
      await Promise.all(
        scheduledInterviews.map(async (interview) => {
          if (interview.meetingId) {
            await deleteTeamsMeeting(interview.interviewerId, interview.meetingId);
          }
          if (interview.calendarEventId) {
            await removeInterviewFromCalendar(interview.interviewerId, interview.calendarEventId);
          }
        })
      );
    }

    // STEP 3: Create activity record for rejection
    await prisma.activity.create({
      data: {
        applicationId,
        userId: user.id,
        action: "APPLICATION_REJECTED",
        entityType: "APPLICATION",
        entityId: applicationId,
        metadata: {
          applicantName,
          isGuestApplicant,
          jobTitle: application.job.title,
          previousStatus: application.status,
          rejectedReason: rejectedReason || null,
          emailSent: false, // Email is NOT sent automatically
        },
      },
    });

    invalidateCandidateLists(user.companyId).catch(() => {});

    return NextResponse.json({
      success: true,
      message: "Application rejected",
    });
  } catch (error) {
    console.error("Error rejecting application:", error);
    return NextResponse.json(
      { success: false, error: "Failed to reject application" },
      { status: 500 }
    );
  }
}
