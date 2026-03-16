import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createTeamsMeeting, MeetingOptions } from "@/lib/microsoft-graph";
import { sendInterviewScheduledEmail } from "@/lib/email-service";
import { cacheAside, cacheDelete, CACHE_KEYS, CACHE_TTL } from "@/lib/redis";

// GET /api/interviews - List all interviews
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const applicationId = searchParams.get("applicationId");
    const upcoming = searchParams.get("upcoming") === "true";

    // Build cache key based on filters
    const cacheKey = `interviews:${status || "all"}:${applicationId || "all"}:${upcoming ? "upcoming" : "all"}`;

    const interviews = await cacheAside(
      cacheKey,
      async () => {
        const where: Record<string, unknown> = {};

        if (status) {
          where.status = status;
        }
        if (applicationId) {
          where.applicationId = applicationId;
        }
        if (upcoming) {
          where.scheduledAt = { gte: new Date() };
          where.status = "SCHEDULED";
        }

        return prisma.interview.findMany({
          where,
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
          orderBy: { scheduledAt: "asc" },
        });
      },
      CACHE_TTL.MEDIUM // 5 minutes
    );

    return NextResponse.json({ success: true, data: interviews });
  } catch (error) {
    console.error("Error fetching interviews:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch interviews" },
      { status: 500 }
    );
  }
}

// POST /api/interviews - Schedule a new interview
export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (!body.applicationId) {
      return NextResponse.json(
        { success: false, error: "Application ID is required" },
        { status: 400 }
      );
    }
    if (!body.scheduledAt) {
      return NextResponse.json(
        { success: false, error: "Scheduled date is required" },
        { status: 400 }
      );
    }

    // CRITICAL: Get the authenticated user - no fallback allowed
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Verify application exists
    const application = await prisma.application.findUnique({
      where: { id: body.applicationId },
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

    // Get candidate/applicant info - works for both registered candidates and guest applicants
    const isGuestApplicant = !application.candidate && !!application.guestApplicant;
    const applicantName = isGuestApplicant
      ? application.guestApplicant!.fullName
      : application.candidate?.fullName || "Unknown Candidate";
    const applicantEmail = isGuestApplicant
      ? application.guestApplicant!.email
      : application.candidate?.email || "";

    const scheduledAt = new Date(body.scheduledAt);
    const durationMinutes = body.durationMinutes || 60;
    const endDateTime = new Date(scheduledAt.getTime() + durationMinutes * 60 * 1000);

    let meetingUrl = body.meetingUrl || null;
    let meetingId: string | null = null;

    // Create Teams meeting if requested and type is VIDEO
    if (body.createTeamsMeeting && (body.type === "VIDEO" || body.type === "video")) {
      const meetingOptions: MeetingOptions = {
        subject: `Interview: ${applicantName} - ${application.job.title}`,
        startDateTime: scheduledAt.toISOString(),
        endDateTime: endDateTime.toISOString(),
        attendees: [applicantEmail],
        description: `Interview for ${application.job.title} position`,
      };

      const meetingResult = await createTeamsMeeting(user.id, meetingOptions);

      if (meetingResult.success && meetingResult.meeting) {
        meetingUrl = meetingResult.meeting.joinUrl;
        meetingId = meetingResult.meeting.id;
      } else {
        console.warn("Failed to create Teams meeting:", meetingResult.error);
      }
    }

    const interview = await prisma.interview.create({
      data: {
        applicationId: body.applicationId,
        interviewerId: body.interviewerId || user.id,
        type: body.type || "VIDEO",
        scheduledAt,
        durationMinutes,
        meetingUrl,
        location: body.location || null,
        status: "SCHEDULED",
        notes: body.notes || null,
      },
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

    // Create activity log
    await prisma.activity.create({
      data: {
        entityType: "interview",
        entityId: interview.id,
        action: "interview_scheduled",
        applicationId: body.applicationId,
        userId: user.id,
        metadata: {
          type: interview.type,
          scheduledAt: interview.scheduledAt,
          candidateName: applicantName,
          jobTitle: application.job.title,
        },
      },
    });

    // Create notification for interviewer
    if (body.interviewerId && body.interviewerId !== user.id) {
      // For guest applicants, link to the application page instead of candidate page
      const actionUrl = isGuestApplicant
        ? `/dashboard/jobs/${application.jobId}/applicants/${application.id}`
        : `/dashboard/candidates/${application.candidateId}`;

      await prisma.notification.create({
        data: {
          userId: body.interviewerId,
          type: "INTERVIEW_SCHEDULED",
          title: "Interview Scheduled",
          message: `You have an interview scheduled with ${applicantName} for ${application.job.title}`,
          actionUrl,
        },
      });
    }

    // Send email notification to candidate if requested - MUST succeed or operation fails
    if (body.sendEmailNotification && applicantEmail) {
      const interviewTime = scheduledAt.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
      const interviewDate = scheduledAt.toISOString().split("T")[0];

      const emailResult = await sendInterviewScheduledEmail({
        userId: user.id,
        candidateEmail: applicantEmail,
        candidateName: applicantName,
        jobTitle: application.job.title,
        interviewDate,
        interviewTime,
        interviewDuration: `${durationMinutes} minutes`,
        interviewType: body.type === "VIDEO" ? "video" : body.type === "PHONE" ? "phone" : "in-person",
        meetingLink: meetingUrl || undefined,
        meetingLocation: body.location || undefined,
        additionalNotes: body.notes || undefined,
        companyName: application.job.company?.name || "SecureMax",
        companyLogo: application.job.company?.logoUrl || undefined,
        applicationId: body.applicationId,
        candidateId: application.candidateId || undefined,
      });

      if (!emailResult.success) {
        // Rollback: delete the interview if email fails
        await prisma.interview.delete({ where: { id: interview.id } });
        // Delete the activity log
        await prisma.activity.deleteMany({
          where: { entityId: interview.id, entityType: "interview" },
        });
        // Delete notification if we created one
        if (body.interviewerId && body.interviewerId !== user.id) {
          await prisma.notification.deleteMany({
            where: {
              userId: body.interviewerId,
              type: "INTERVIEW_SCHEDULED",
              actionUrl: { contains: application.id },
            },
          });
        }

        console.error("Failed to send interview email:", emailResult.error);
        return NextResponse.json(
          { success: false, error: "Failed to send interview notification email. Please try again." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ success: true, data: interview });
  } catch (error) {
    console.error("Error scheduling interview:", error);
    return NextResponse.json(
      { success: false, error: "Failed to schedule interview" },
      { status: 500 }
    );
  }
}
