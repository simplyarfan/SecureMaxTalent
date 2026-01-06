import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { sendInterviewCancelledEmail } from "@/lib/email-service";

// GET /api/interviews/[id] - Get a single interview
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const interview = await prisma.interview.findUnique({
      where: { id },
      include: {
        application: {
          include: {
            candidate: {
              select: { id: true, fullName: true, email: true, phone: true },
            },
            job: {
              select: { id: true, title: true, department: true },
            },
          },
        },
        interviewer: {
          select: { id: true, fullName: true, avatarUrl: true, email: true },
        },
      },
    });

    if (!interview) {
      return NextResponse.json(
        { success: false, error: "Interview not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: interview });
  } catch (error) {
    console.error("Error fetching interview:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch interview" },
      { status: 500 }
    );
  }
}

// PATCH /api/interviews/[id] - Update an interview
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // CRITICAL: Get the authenticated user
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;
    const body = await request.json();

    const existingInterview = await prisma.interview.findUnique({
      where: { id },
      include: {
        application: {
          include: {
            candidate: true,
            job: true,
          },
        },
      },
    });
    if (!existingInterview) {
      return NextResponse.json(
        { success: false, error: "Interview not found" },
        { status: 404 }
      );
    }

    const updateData: Record<string, unknown> = {};

    if (body.type !== undefined) {
      updateData.type = body.type;
    }
    if (body.scheduledAt !== undefined) {
      updateData.scheduledAt = new Date(body.scheduledAt);
    }
    if (body.durationMinutes !== undefined) {
      updateData.durationMinutes = body.durationMinutes;
    }
    if (body.meetingUrl !== undefined) {
      updateData.meetingUrl = body.meetingUrl;
    }
    if (body.location !== undefined) {
      updateData.location = body.location;
    }
    if (body.status !== undefined) {
      updateData.status = body.status;
    }
    if (body.feedback !== undefined) {
      updateData.feedback = body.feedback;
    }
    if (body.rating !== undefined) {
      updateData.rating = body.rating;
    }
    if (body.notes !== undefined) {
      updateData.notes = body.notes;
    }
    if (body.interviewerId !== undefined) {
      updateData.interviewerId = body.interviewerId;
    }

    const interview = await prisma.interview.update({
      where: { id },
      data: updateData,
      include: {
        application: {
          include: {
            candidate: {
              select: { id: true, fullName: true, email: true },
            },
            job: {
              select: { id: true, title: true, department: true },
            },
          },
        },
        interviewer: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
      },
    });

    // Log status change with the authenticated user
    if (body.status && body.status !== existingInterview.status) {
      await prisma.activity.create({
        data: {
          entityType: "interview",
          entityId: interview.id,
          action: `interview_${body.status.toLowerCase()}`,
          applicationId: existingInterview.applicationId,
          userId: authUser.id, // Use the authenticated user
          metadata: {
            oldStatus: existingInterview.status,
            newStatus: body.status,
          },
        },
      });
    }

    return NextResponse.json({ success: true, data: interview });
  } catch (error) {
    console.error("Error updating interview:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update interview" },
      { status: 500 }
    );
  }
}

// DELETE /api/interviews/[id] - Cancel/delete an interview
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // CRITICAL: Get the authenticated user
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    // Try to parse body for optional reason and sendEmail flag
    let reason: string | undefined;
    let sendEmail = true; // Default to sending email
    try {
      const body = await request.json();
      reason = body.reason;
      if (body.sendEmail !== undefined) {
        sendEmail = body.sendEmail;
      }
    } catch {
      // No body or invalid JSON - continue with defaults
    }

    const interview = await prisma.interview.findUnique({
      where: { id },
      include: {
        application: {
          include: {
            candidate: true,
            guestApplicant: true,
            job: {
              include: {
                company: true,
              },
            },
          },
        },
      },
    });
    if (!interview) {
      return NextResponse.json(
        { success: false, error: "Interview not found" },
        { status: 404 }
      );
    }

    // Mark as cancelled instead of deleting
    await prisma.interview.update({
      where: { id },
      data: { status: "CANCELLED" },
    });

    // Get candidate/guest applicant info
    const isGuestApplicant =
      !interview.application.candidate && !!interview.application.guestApplicant;
    const applicantName = isGuestApplicant
      ? interview.application.guestApplicant!.fullName
      : interview.application.candidate?.fullName || "Unknown Candidate";
    const applicantEmail = isGuestApplicant
      ? interview.application.guestApplicant!.email
      : interview.application.candidate?.email || "";

    // Log cancellation with the authenticated user
    await prisma.activity.create({
      data: {
        entityType: "interview",
        entityId: id,
        action: "interview_cancelled",
        applicationId: interview.applicationId,
        userId: authUser.id, // Use the authenticated user
        metadata: {
          candidateName: applicantName,
          jobTitle: interview.application.job.title,
          reason: reason || null,
        },
      },
    });

    // Send cancellation email if applicant has email and sendEmail is true - MUST succeed
    if (sendEmail && applicantEmail) {
      // Format date and time
      const scheduledDate = new Date(interview.scheduledAt);
      const formattedDate = scheduledDate.toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      const formattedTime = scheduledDate.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });

      // Map interview type to email format
      const emailInterviewType: "video" | "phone" | "in-person" =
        interview.type === "VIDEO"
          ? "video"
          : interview.type === "PHONE_SCREEN"
            ? "phone"
            : "in-person";

      const emailResult = await sendInterviewCancelledEmail({
        userId: authUser.id,
        candidateEmail: applicantEmail,
        candidateName: applicantName,
        jobTitle: interview.application.job.title,
        interviewDate: formattedDate,
        interviewTime: formattedTime,
        interviewType: emailInterviewType,
        reason,
        companyName: interview.application.job.company?.name || "SecureMax",
        companyLogo: interview.application.job.company?.logoUrl || undefined,
        applicationId: interview.applicationId,
        candidateId: interview.application.candidateId || undefined,
      });

      if (!emailResult.success) {
        // Rollback: revert interview status back to SCHEDULED
        await prisma.interview.update({
          where: { id },
          data: { status: "SCHEDULED" },
        });
        // Delete the activity log we just created
        await prisma.activity.deleteMany({
          where: { entityId: id, entityType: "interview", action: "interview_cancelled" },
        });

        console.error("Failed to send cancellation email:", emailResult.error);
        return NextResponse.json(
          { success: false, error: "Failed to send cancellation notification email. Please try again." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: sendEmail && applicantEmail
        ? "Interview cancelled and notification sent"
        : "Interview cancelled",
    });
  } catch (error) {
    console.error("Error cancelling interview:", error);
    return NextResponse.json(
      { success: false, error: "Failed to cancel interview" },
      { status: 500 }
    );
  }
}
