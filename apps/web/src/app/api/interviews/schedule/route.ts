import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createTeamsMeeting, MeetingOptions } from "@/lib/microsoft-graph";
import { sendInterviewScheduledEmail } from "@/lib/email-service";
import {
  notifyInterviewScheduled,
  notifyApplicationStatusChange,
  getUsersToNotifyForJob,
} from "@/lib/notifications";

// POST /api/interviews/schedule - Schedule an interview with optional Teams meeting
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const {
      applicationId,
      candidateId,
      scheduledDate,
      scheduledTime,
      duration = 60,
      interviewType,
      interviewers = [],
      location,
      notes,
      createTeamsMeetingFlag = false,
      sendEmailNotification = true,
    } = body;

    // Validate required fields
    if (!applicationId || !candidateId || !scheduledDate || !scheduledTime || !interviewType) {
      return NextResponse.json(
        {
          success: false,
          error: "Application ID, candidate ID, date, time, and interview type are required",
        },
        { status: 400 }
      );
    }

    // Get application and candidate data
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        job: {
          include: {
            company: true,
          },
        },
        candidate: true,
      },
    });

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    const candidate = application.candidate;
    const job = application.job;
    const company = job.company;

    if (!candidate) {
      return NextResponse.json(
        { success: false, error: "Candidate not found" },
        { status: 404 }
      );
    }

    // Parse date and time
    const interviewDateTime = new Date(`${scheduledDate}T${scheduledTime}`);
    const endDateTime = new Date(interviewDateTime.getTime() + duration * 60 * 1000);

    let meetingLink: string | undefined;
    let meetingId: string | undefined;

    // Create Teams meeting if requested and interview type is video
    if (createTeamsMeetingFlag && interviewType === "video") {
      const meetingOptions: MeetingOptions = {
        subject: `Interview: ${candidate.fullName} - ${job.title}`,
        startDateTime: interviewDateTime.toISOString(),
        endDateTime: endDateTime.toISOString(),
        attendees: [candidate.email, ...interviewers.filter((i: string) => i.includes("@"))],
        description: `Interview for ${job.title} position at ${company?.name || "SecureMax"}`,
      };

      const meetingResult = await createTeamsMeeting(user.id, meetingOptions);

      if (meetingResult.success && meetingResult.meeting) {
        meetingLink = meetingResult.meeting.joinUrl;
        meetingId = meetingResult.meeting.id;
      } else {
        // Log warning but don't fail the request
        console.warn("Failed to create Teams meeting:", meetingResult.error);
      }
    }

    // Map interview type to enum value (InterviewType: PHONE_SCREEN, VIDEO, ONSITE, TECHNICAL, CULTURE_FIT)
    const typeMap: Record<string, "PHONE_SCREEN" | "VIDEO" | "ONSITE" | "TECHNICAL" | "CULTURE_FIT"> = {
      video: "VIDEO",
      phone: "PHONE_SCREEN",
      "in-person": "ONSITE",
      technical: "TECHNICAL",
      culture: "CULTURE_FIT",
    };

    // Create interview record
    const interview = await prisma.interview.create({
      data: {
        applicationId,
        interviewerId: user.id,
        scheduledAt: interviewDateTime,
        durationMinutes: duration,
        type: typeMap[interviewType] || "VIDEO",
        status: "SCHEDULED",
        location: interviewType === "in-person" ? location : undefined,
        meetingUrl: meetingLink || undefined,
        notes: notes || undefined,
      },
      include: {
        application: {
          include: {
            candidate: {
              select: {
                id: true,
                fullName: true,
                email: true,
              },
            },
            job: {
              select: {
                id: true,
                title: true,
              },
            },
          },
        },
        interviewer: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    // Update application status to INTERVIEW
    await prisma.application.update({
      where: { id: applicationId },
      data: { status: "INTERVIEW" },
    });

    // Create activity log for interview scheduling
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
          candidateName: candidate.fullName,
          jobTitle: job.title,
          interviewType,
          meetingLink: meetingLink || null,
        },
      },
    });

    // Send email notification if requested - MUST succeed or operation fails
    if (sendEmailNotification) {
      const emailResult = await sendInterviewScheduledEmail({
        userId: user.id,
        candidateEmail: candidate.email,
        candidateName: candidate.fullName,
        jobTitle: job.title,
        interviewDate: scheduledDate,
        interviewTime: scheduledTime,
        interviewDuration: `${duration} minutes`,
        interviewType,
        interviewers: interviewers.length > 0 ? interviewers : undefined,
        meetingLink,
        meetingLocation: interviewType === "in-person" ? location : undefined,
        additionalNotes: notes,
        companyName: company?.name || "SecureMax",
        companyLogo: company?.logoUrl || undefined,
        applicationId,
        candidateId,
      });

      if (!emailResult.success) {
        // Rollback: delete the interview if email fails
        await prisma.interview.delete({ where: { id: interview.id } });
        // Revert application status
        await prisma.application.update({
          where: { id: applicationId },
          data: { status: "SCREENING" },
        });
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

    // Send candidate notification (portal)
    notifyApplicationStatusChange(applicationId, "INTERVIEW", {
      interviewDate: interviewDateTime,
    }).catch((err) => console.error("Failed to send candidate notification:", err));

    // Send notifications to dashboard users (recruiters, hiring managers)
    getUsersToNotifyForJob(job.id, user.id)
      .then((userIds) => {
        notifyInterviewScheduled({
          interviewId: interview.id,
          applicationId,
          candidateName: candidate.fullName,
          jobTitle: job.title,
          jobId: job.id,
          scheduledAt: interviewDateTime,
          interviewerName: user.fullName,
          notifyUserIds: userIds,
        });
      })
      .catch((err) => console.error("Failed to send dashboard notifications:", err));

    return NextResponse.json(
      {
        success: true,
        data: interview,
        message: sendEmailNotification
          ? "Interview scheduled and notification sent"
          : "Interview scheduled",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Schedule interview error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to schedule interview" },
      { status: 500 }
    );
  }
}
