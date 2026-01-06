import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createTeamsMeeting, MeetingOptions } from "@/lib/microsoft-graph";
import { sendInterviewScheduledEmail } from "@/lib/email-service";

// Map frontend type to Prisma enum
function mapInterviewType(
  type: string
): "PHONE_SCREEN" | "VIDEO" | "ONSITE" | "TECHNICAL" | "CULTURE_FIT" {
  const mapping: Record<
    string,
    "PHONE_SCREEN" | "VIDEO" | "ONSITE" | "TECHNICAL" | "CULTURE_FIT"
  > = {
    VIDEO: "VIDEO",
    PHONE: "PHONE_SCREEN",
    IN_PERSON: "ONSITE",
    TECHNICAL: "TECHNICAL",
    CULTURE_FIT: "CULTURE_FIT",
    // Also support lowercase variants
    video: "VIDEO",
    phone: "PHONE_SCREEN",
    "in-person": "ONSITE",
    technical: "TECHNICAL",
    culture: "CULTURE_FIT",
  };
  return mapping[type] || "VIDEO";
}

// GET /api/applications/[id]/interviews - Get interviews for an application
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: applicationId } = await params;

    const interviews = await prisma.interview.findMany({
      where: { applicationId },
      include: {
        interviewer: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
      },
      orderBy: { scheduledAt: "desc" },
    });

    return NextResponse.json({ success: true, data: interviews });
  } catch (error) {
    console.error("Error fetching interviews:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch interviews" },
      { status: 500 }
    );
  }
}

// POST /api/applications/[id]/interviews - Schedule a new interview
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
    const body = await request.json();
    const {
      type,
      scheduledAt,
      durationMinutes = 60,
      notes,
      sendInvite = true,
      location,
      ccEmails = [],
      bccEmails = [],
      extraAttachments = [],
    } = body;

    if (!scheduledAt) {
      return NextResponse.json(
        { success: false, error: "Scheduled date is required" },
        { status: 400 }
      );
    }

    // Verify application exists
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

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Get candidate/applicant info
    const isGuestApplicant =
      !application.candidate && !!application.guestApplicant;
    const applicantName = isGuestApplicant
      ? application.guestApplicant!.fullName
      : application.candidate?.fullName || "Unknown Candidate";
    const applicantEmail = isGuestApplicant
      ? application.guestApplicant!.email
      : application.candidate?.email || "";

    const scheduledDate = new Date(scheduledAt);
    const endDateTime = new Date(
      scheduledDate.getTime() + durationMinutes * 60 * 1000
    );
    const interviewType = mapInterviewType(type);

    let meetingUrl: string | null = null;

    // Create Teams meeting if type is VIDEO and user has Microsoft connected
    if (interviewType === "VIDEO" && user.microsoftConnected) {
      const meetingOptions: MeetingOptions = {
        subject: `Interview: ${applicantName} - ${application.job.title}`,
        startDateTime: scheduledDate.toISOString(),
        endDateTime: endDateTime.toISOString(),
        attendees: [applicantEmail, ...ccEmails].filter(Boolean),
        description: `Interview for ${application.job.title} position at ${application.job.company?.name || "SecureMax"}`,
      };

      const meetingResult = await createTeamsMeeting(user.id, meetingOptions);

      if (meetingResult.success && meetingResult.meeting) {
        meetingUrl = meetingResult.meeting.joinUrl;
      } else {
        console.warn("Failed to create Teams meeting:", meetingResult.error);
      }
    }

    // Create interview record
    const interview = await prisma.interview.create({
      data: {
        applicationId,
        interviewerId: user.id,
        type: interviewType,
        scheduledAt: scheduledDate,
        durationMinutes,
        meetingUrl,
        location: interviewType === "ONSITE" ? location : null,
        status: "SCHEDULED",
        notes: notes || null,
      },
      include: {
        application: {
          include: {
            candidate: {
              select: { id: true, fullName: true, email: true },
            },
            guestApplicant: {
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

    // Update application status to INTERVIEW if not already
    if (application.status !== "INTERVIEW") {
      await prisma.application.update({
        where: { id: applicationId },
        data: { status: "INTERVIEW" },
      });
    }

    // Create activity log
    await prisma.activity.create({
      data: {
        entityType: "interview",
        entityId: interview.id,
        action: "interview_scheduled",
        applicationId,
        userId: user.id,
        metadata: {
          type: interview.type,
          scheduledAt: interview.scheduledAt,
          candidateName: applicantName,
          jobTitle: application.job.title,
          meetingUrl: meetingUrl || null,
        },
      },
    });

    // Send email notification if requested - MUST succeed or operation fails
    if (sendInvite && applicantEmail) {
      // Map type to lowercase for email service
      const emailInterviewType: "video" | "phone" | "in-person" =
        type === "VIDEO" || type === "video"
          ? "video"
          : type === "PHONE" || type === "phone"
            ? "phone"
            : "in-person";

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

      const emailResult = await sendInterviewScheduledEmail({
        userId: user.id,
        candidateEmail: applicantEmail,
        candidateName: applicantName,
        jobTitle: application.job.title,
        interviewDate: formattedDate,
        interviewTime: formattedTime,
        interviewDuration: `${durationMinutes} minutes`,
        interviewType: emailInterviewType,
        interviewers: ccEmails.length > 0 ? ccEmails : undefined,
        meetingLink: meetingUrl || undefined,
        meetingLocation: emailInterviewType === "in-person" ? location : undefined,
        additionalNotes: notes || undefined,
        companyName: application.job.company?.name || "SecureMax",
        companyLogo: application.job.company?.logoUrl || undefined,
        applicationId,
        candidateId: application.candidateId || undefined,
      });

      if (!emailResult.success) {
        // Rollback: delete the interview if email fails
        await prisma.interview.delete({ where: { id: interview.id } });
        // Revert application status if we changed it
        if (application.status !== "INTERVIEW") {
          await prisma.application.update({
            where: { id: applicationId },
            data: { status: application.status },
          });
        }
        // Delete the activity log
        await prisma.activity.deleteMany({
          where: { entityId: interview.id, entityType: "interview" },
        });

        console.error("Failed to send interview email:", emailResult.error);
        return NextResponse.json(
          { success: false, error: "Failed to send interview notification email. Please try again." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      data: interview,
      message: sendInvite
        ? "Interview scheduled and notification sent"
        : "Interview scheduled",
    });
  } catch (error) {
    console.error("Error scheduling interview:", error);
    return NextResponse.json(
      { success: false, error: "Failed to schedule interview" },
      { status: 500 }
    );
  }
}
