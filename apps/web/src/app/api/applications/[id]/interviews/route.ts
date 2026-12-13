import { NextResponse, after } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createTeamsMeeting, MeetingOptions } from "@/lib/microsoft-graph";
import { resolveInterviewer } from "@/lib/interviewer";
import { sendInterviewScheduledEmail, EmailAttachment } from "@/lib/email-service";
import {
  addInterviewToCalendar,
  buildInterviewIcsAttachment,
  formatDuration,
  formatInterviewSlot,
  getApplicantContact,
  toInterviewMode,
  InterviewCalendarDetails,
} from "@/lib/interview-service";
import {
  notifyApplicationStatusChange,
  notifyInterviewScheduled,
  getUsersToNotifyForJob,
} from "@/lib/notifications";

const MAX_ATTACHMENTS = 5;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10MB per file
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
    PHONE_SCREEN: "PHONE_SCREEN",
    ONSITE: "ONSITE",
    TECHNICAL: "TECHNICAL",
    CULTURE_FIT: "CULTURE_FIT",
  };
  return mapping[type] || "VIDEO";
}

function cleanEmails(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((e): e is string => typeof e === "string" && EMAIL_PATTERN.test(e.trim()));
}

function cleanAttachments(value: unknown): EmailAttachment[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (a): a is EmailAttachment =>
        !!a &&
        typeof a.name === "string" &&
        typeof a.contentType === "string" &&
        typeof a.contentBytes === "string" &&
        // base64 is ~4/3 of the original size
        (a.contentBytes.length * 3) / 4 <= MAX_ATTACHMENT_BYTES
    )
    .slice(0, MAX_ATTACHMENTS);
}

/** Loads the application if it belongs to the user's company */
async function findCompanyApplication(applicationId: string, companyId: string) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      candidate: true,
      guestApplicant: true,
      job: { include: { company: true } },
    },
  });
  if (!application || application.job.companyId !== companyId) return null;
  return application;
}

// GET /api/applications/[id]/interviews - Get interviews for an application
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id: applicationId } = await params;
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { job: { select: { companyId: true } } },
    });
    if (!application || application.job.companyId !== user.companyId) {
      return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });
    }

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
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id: applicationId } = await params;
    const body = await request.json();
    const { type, scheduledAt, notes, sendInvite = true, location } = body;
    const durationMinutes = Number(body.durationMinutes) || 60;
    const ccEmails = cleanEmails(body.ccEmails);
    const bccEmails = cleanEmails(body.bccEmails);
    const extraAttachments = cleanAttachments(body.extraAttachments);

    const scheduledDate = new Date(scheduledAt);
    if (!scheduledAt || Number.isNaN(scheduledDate.getTime())) {
      return NextResponse.json(
        { success: false, error: "A valid interview date and time is required" },
        { status: 400 }
      );
    }
    if (scheduledDate.getTime() <= Date.now()) {
      return NextResponse.json(
        { success: false, error: "Interview time must be in the future" },
        { status: 400 }
      );
    }

    const application = await findCompanyApplication(applicationId, user.companyId);
    if (!application) {
      return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });
    }

    const applicant = getApplicantContact(application);
    const companyName = application.job.company?.name || "SecureMax";
    const endDateTime = new Date(scheduledDate.getTime() + durationMinutes * 60 * 1000);
    const interviewType = mapInterviewType(type);

    // Teams meeting for video interviews when the interviewer has Microsoft connected
    // Or the interviewer's own link, when they chose not to make one
    const interviewer = await resolveInterviewer(body.interviewerId, user);
    if (!interviewer) {
      return NextResponse.json({ success: false, error: "Pick someone on your team to run the interview" }, { status: 400 });
    }
    const makeTeams = body.makeTeams !== false;
    const ownLink = typeof body.meetingUrl === "string" && /^https:\/\/\S+$/.test(body.meetingUrl.trim()) ? body.meetingUrl.trim() : null;
    let meetingUrl: string | null = interviewType === "VIDEO" && !makeTeams ? ownLink : null;
    let meetingId: string | null = null;
    if (interviewType === "VIDEO" && makeTeams && user.microsoftConnected) {
      const meetingOptions: MeetingOptions = {
        subject: `Interview: ${applicant.name} - ${application.job.title}`,
        startDateTime: scheduledDate.toISOString(),
        endDateTime: endDateTime.toISOString(),
        attendees: [applicant.email, ...ccEmails].filter(Boolean),
        description: `Interview for ${application.job.title} position at ${companyName}`,
      };
      const meetingResult = await createTeamsMeeting(user.id, meetingOptions);
      if (meetingResult.success && meetingResult.meeting) {
        meetingUrl = meetingResult.meeting.joinUrl;
        meetingId = meetingResult.meeting.id;
      } else {
        console.warn("Failed to create Teams meeting:", meetingResult.error);
      }
    }

    const previousStatus = application.status;

    const interview = await prisma.$transaction(async (tx) => {
      const created = await tx.interview.create({
        data: {
          applicationId,
          interviewerId: interviewer.id,
          type: interviewType,
          scheduledAt: scheduledDate,
          durationMinutes,
          meetingUrl,
          meetingId,
          location: interviewType === "ONSITE" ? location || null : null,
          status: "SCHEDULED",
          notes: notes || null,
        },
      });

      // Booking an interview is the step into Interview; later stages stay where they are
      if (previousStatus === "NEW" || previousStatus === "SCREENING") {
        await tx.application.update({
          where: { id: applicationId },
          data: { status: "INTERVIEW" },
        });
      }

      await tx.activity.create({
        data: {
          entityType: "interview",
          entityId: created.id,
          action: "interview_scheduled",
          applicationId,
          userId: user.id,
          metadata: {
            type: created.type,
            scheduledAt: created.scheduledAt,
            candidateName: applicant.name,
            jobTitle: application.job.title,
            meetingUrl,
          },
        },
      });

      return created;
    });

    const calendarDetails: InterviewCalendarDetails = {
      interviewId: interview.id,
      applicantName: applicant.name,
      applicantEmail: applicant.email,
      jobTitle: application.job.title,
      companyName,
      type: interview.type,
      start: scheduledDate,
      durationMinutes,
      meetingUrl,
      location: interview.location,
      organizer: { name: user.fullName, email: user.microsoftEmail || user.email },
    };

    // Email the candidate (with an .ics so it lands in their calendar). This must succeed.
    if (sendInvite && applicant.email) {
      const slot = formatInterviewSlot(scheduledDate);
      const emailResult = await sendInterviewScheduledEmail({
        userId: user.id,
        candidateEmail: applicant.email,
        candidateName: applicant.name,
        jobTitle: application.job.title,
        interviewDate: slot.date,
        interviewTime: slot.time,
        interviewDuration: formatDuration(durationMinutes),
        interviewType: toInterviewMode(interview.type),
        interviewers: [interviewer.fullName],
        meetingLink: meetingUrl || undefined,
        meetingLocation: interview.location || undefined,
        startsAt: new Date(scheduledDate),
        durationMinutes: durationMinutes,
        companyName,
        companyLogo: application.job.company?.logoUrl || undefined,
        applicationId,
        candidateId: application.candidateId || undefined,
        ccEmails,
        bccEmails,
        attachments: [buildInterviewIcsAttachment(calendarDetails), ...extraAttachments],
      });

      if (!emailResult.success) {
        // Roll back so the recruiter can try again
        await prisma.$transaction([
          prisma.activity.deleteMany({ where: { entityId: interview.id, entityType: "interview" } }),
          prisma.interview.delete({ where: { id: interview.id } }),
          ...(previousStatus !== "INTERVIEW"
            ? [prisma.application.update({ where: { id: applicationId }, data: { status: previousStatus } })]
            : []),
        ]);

        console.error("Failed to send interview email:", emailResult.error);
        return NextResponse.json(
          { success: false, error: "Failed to send interview notification email. Please try again." },
          { status: 500 }
        );
      }
    }

    // Interviewer's Outlook calendar (best effort)
    if (user.microsoftConnected) {
      const calendarEventId = await addInterviewToCalendar(user.id, calendarDetails);
      if (calendarEventId) {
        await prisma.interview.update({ where: { id: interview.id }, data: { calendarEventId } });
      }
    }

    // In-app notifications for the candidate portal and the hiring team, after the response
    after(async () => {
      try {
        if (previousStatus === "NEW" || previousStatus === "SCREENING") {
          await notifyApplicationStatusChange(applicationId, "INTERVIEW", { interviewDate: scheduledDate });
        }
        const userIds = await getUsersToNotifyForJob(application.jobId, user.id);
        await notifyInterviewScheduled({
          interviewId: interview.id,
          applicationId,
          candidateName: applicant.name,
          jobTitle: application.job.title,
          jobId: application.jobId,
          scheduledAt: scheduledDate,
          interviewerName: interviewer.fullName,
          // The chosen interviewer always hears about it, even if they don't follow the job
          notifyUserIds: interviewer.id !== user.id && !userIds.includes(interviewer.id) ? [...userIds, interviewer.id] : userIds,
        });
      } catch (err) {
        console.error("Interview notifications failed:", err);
      }
    });

    const saved = await prisma.interview.findUnique({
      where: { id: interview.id },
      include: {
        interviewer: { select: { id: true, fullName: true, avatarUrl: true } },
      },
    });

    return NextResponse.json({
      success: true,
      data: saved,
      message: sendInvite ? "Interview scheduled and notification sent" : "Interview scheduled",
    });
  } catch (error) {
    console.error("Error scheduling interview:", error);
    return NextResponse.json(
      { success: false, error: "Failed to schedule interview" },
      { status: 500 }
    );
  }
}
