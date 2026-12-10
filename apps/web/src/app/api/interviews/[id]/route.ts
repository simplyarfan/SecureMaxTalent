import { NextResponse, after } from "next/server";
import type { InterviewStatus, InterviewType, Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { owesFeedback } from "@/lib/scorecard";
import { updateTeamsMeeting, deleteTeamsMeeting } from "@/lib/microsoft-graph";
import {
  sendInterviewCancelledEmail,
  sendInterviewRescheduledEmail,
} from "@/lib/email-service";
import {
  buildInterviewIcsAttachment,
  formatDuration,
  formatInterviewSlot,
  getApplicantContact,
  removeInterviewFromCalendar,
  toInterviewMode,
  updateInterviewInCalendar,
  InterviewCalendarDetails,
} from "@/lib/interview-service";
import {
  getUsersToNotifyForJob,
  notifyInterviewCancelled,
  notifyInterviewRescheduled,
} from "@/lib/notifications";

const INTERVIEW_STATUSES: InterviewStatus[] = [
  "SCHEDULED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
];
const INTERVIEW_TYPES: InterviewType[] = [
  "PHONE_SCREEN",
  "VIDEO",
  "ONSITE",
  "TECHNICAL",
  "CULTURE_FIT",
  "FINAL",
];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanEmails(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((e): e is string => typeof e === "string" && EMAIL_PATTERN.test(e.trim()));
}

/** Loads the interview with everything the emails need, if it belongs to the user's company */
async function findCompanyInterview(id: string, companyId: string) {
  const interview = await prisma.interview.findUnique({
    where: { id },
    include: {
      application: {
        include: {
          candidate: true,
          guestApplicant: true,
          job: { include: { company: true } },
        },
      },
      interviewer: {
        select: { id: true, fullName: true, email: true, microsoftEmail: true, avatarUrl: true },
      },
    },
  });
  if (!interview || interview.application.job.companyId !== companyId) return null;
  return interview;
}

type CompanyInterview = NonNullable<Awaited<ReturnType<typeof findCompanyInterview>>>;

function calendarDetails(
  interview: CompanyInterview,
  overrides: Partial<InterviewCalendarDetails> = {}
): InterviewCalendarDetails {
  const applicant = getApplicantContact(interview.application);
  return {
    interviewId: interview.id,
    applicantName: applicant.name,
    applicantEmail: applicant.email,
    jobTitle: interview.application.job.title,
    companyName: interview.application.job.company?.name || "SecureMax",
    type: interview.type,
    start: interview.scheduledAt,
    durationMinutes: interview.durationMinutes,
    meetingUrl: interview.meetingUrl,
    location: interview.location,
    organizer: {
      name: interview.interviewer.fullName,
      email: interview.interviewer.microsoftEmail || interview.interviewer.email,
    },
    ...overrides,
  };
}

// GET /api/interviews/[id] - Get a single interview
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const interview = await findCompanyInterview(id, user.companyId);
    if (!interview) {
      return NextResponse.json({ success: false, error: "Interview not found" }, { status: 404 });
    }

    // Blind feedback: hide this scorecard from anyone who still owes their own
    let hideFeedback = false;
    if (interview.interviewer.id !== user.id) {
      const siblings = await prisma.interview.findMany({
        where: { applicationId: interview.applicationId, status: { not: "CANCELLED" } },
        select: { id: true, interviewerId: true, feedback: true },
      });
      hideFeedback = owesFeedback(siblings, user.id);
    }

    const applicant = getApplicantContact(interview.application);
    return NextResponse.json({
      success: true,
      data: {
        id: interview.id,
        applicationId: interview.applicationId,
        type: interview.type,
        status: interview.status,
        scheduledAt: interview.scheduledAt,
        durationMinutes: interview.durationMinutes,
        meetingUrl: interview.meetingUrl,
        location: interview.location,
        feedback: hideFeedback ? null : interview.feedback,
        rating: hideFeedback ? null : interview.rating,
        notes: interview.notes,
        interviewer: {
          id: interview.interviewer.id,
          fullName: interview.interviewer.fullName,
          avatarUrl: interview.interviewer.avatarUrl,
          email: interview.interviewer.email,
        },
        applicant,
        job: {
          id: interview.application.job.id,
          title: interview.application.job.title,
          department: interview.application.job.department,
        },
      },
    });
  } catch (error) {
    console.error("Error fetching interview:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch interview" },
      { status: 500 }
    );
  }
}

// PATCH /api/interviews/[id] - Update an interview (status, feedback, or reschedule)
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();

    const existing = await findCompanyInterview(id, user.companyId);
    if (!existing) {
      return NextResponse.json({ success: false, error: "Interview not found" }, { status: 404 });
    }

    const updateData: Prisma.InterviewUncheckedUpdateInput = {};

    if (body.type !== undefined) {
      if (!INTERVIEW_TYPES.includes(body.type)) {
        return NextResponse.json({ success: false, error: "Invalid interview type" }, { status: 400 });
      }
      updateData.type = body.type;
    }
    if (body.status !== undefined) {
      if (!INTERVIEW_STATUSES.includes(body.status)) {
        return NextResponse.json({ success: false, error: "Invalid interview status" }, { status: 400 });
      }
      updateData.status = body.status;
    }
    if (body.durationMinutes !== undefined) updateData.durationMinutes = Number(body.durationMinutes) || 60;
    if (body.location !== undefined) updateData.location = body.location || null;
    if (body.notes !== undefined) updateData.notes = body.notes;

    // A new time means a reschedule: update Teams, Outlook and tell the candidate
    let newStart: Date | null = null;
    if (body.scheduledAt !== undefined) {
      newStart = new Date(body.scheduledAt);
      if (Number.isNaN(newStart.getTime())) {
        return NextResponse.json({ success: false, error: "Invalid date" }, { status: 400 });
      }
      if (newStart.getTime() === existing.scheduledAt.getTime()) {
        newStart = null;
      } else {
        if (newStart.getTime() <= Date.now()) {
          return NextResponse.json(
            { success: false, error: "Interview time must be in the future" },
            { status: 400 }
          );
        }
        updateData.scheduledAt = newStart;
      }
    }
    const isReschedule = newStart !== null || (body.durationMinutes !== undefined && updateData.durationMinutes !== existing.durationMinutes);

    const interview = await prisma.interview.update({
      where: { id },
      data: updateData,
      include: {
        interviewer: { select: { id: true, fullName: true, avatarUrl: true } },
      },
    });

    if (body.status && body.status !== existing.status) {
      await prisma.activity.create({
        data: {
          entityType: "interview",
          entityId: interview.id,
          action: `interview_${String(body.status).toLowerCase()}`,
          applicationId: existing.applicationId,
          userId: user.id,
          metadata: { oldStatus: existing.status, newStatus: body.status },
        },
      });
    }

    if (isReschedule) {
      const details = calendarDetails(existing, {
        start: interview.scheduledAt,
        durationMinutes: interview.durationMinutes,
        location: interview.location,
      });
      const end = new Date(details.start.getTime() + details.durationMinutes * 60 * 1000);
      const applicant = getApplicantContact(existing.application);

      // Email first: if the candidate can't be told, undo the change
      if (body.sendNotification !== false && applicant.email) {
        const previous = formatInterviewSlot(existing.scheduledAt);
        const next = formatInterviewSlot(interview.scheduledAt);
        const emailResult = await sendInterviewRescheduledEmail({
          userId: user.id,
          candidateEmail: applicant.email,
          candidateName: applicant.name,
          jobTitle: details.jobTitle,
          companyName: details.companyName,
          companyLogo: existing.application.job.company?.logoUrl || undefined,
          applicationId: existing.applicationId,
          candidateId: existing.application.candidateId || undefined,
          interviewDate: next.date,
          interviewTime: next.time,
          previousDate: previous.date,
          previousTime: previous.time,
          interviewDuration: formatDuration(interview.durationMinutes),
          interviewType: toInterviewMode(interview.type),
          interviewers: [existing.interviewer.fullName],
          meetingLink: interview.meetingUrl || undefined,
          meetingLocation: interview.location || undefined,
          startsAt: new Date(interview.scheduledAt),
          durationMinutes: interview.durationMinutes,
          reason: typeof body.reason === "string" ? body.reason : undefined,
          ccEmails: cleanEmails(body.ccEmails),
          bccEmails: cleanEmails(body.bccEmails),
          attachments: [buildInterviewIcsAttachment(details)],
        });

        if (!emailResult.success) {
          await prisma.interview.update({
            where: { id },
            data: {
              scheduledAt: existing.scheduledAt,
              durationMinutes: existing.durationMinutes,
              location: existing.location,
            },
          });
          console.error("Failed to send reschedule email:", emailResult.error);
          return NextResponse.json(
            { success: false, error: "Failed to send the reschedule email. The interview was not changed." },
            { status: 500 }
          );
        }
      }

      // Teams meeting and Outlook event belong to the interviewer (best effort)
      if (existing.meetingId) {
        const result = await updateTeamsMeeting(existing.interviewerId, existing.meetingId, {
          startDateTime: details.start.toISOString(),
          endDateTime: end.toISOString(),
        });
        if (!result.success) console.warn("Could not update Teams meeting:", result.error);
      }
      if (existing.calendarEventId) {
        await updateInterviewInCalendar(existing.interviewerId, existing.calendarEventId, details);
      }

      await prisma.activity.create({
        data: {
          entityType: "interview",
          entityId: id,
          action: "interview_rescheduled",
          applicationId: existing.applicationId,
          userId: user.id,
          metadata: {
            oldScheduledAt: existing.scheduledAt.toISOString(),
            newScheduledAt: interview.scheduledAt.toISOString(),
            reason: typeof body.reason === "string" ? body.reason : null,
          },
        },
      });

      after(async () => {
        try {
          const userIds = await getUsersToNotifyForJob(existing.application.jobId, user.id);
          await notifyInterviewRescheduled({
            interviewId: id,
            applicationId: existing.applicationId,
            candidateName: applicant.name,
            jobTitle: details.jobTitle,
            jobId: existing.application.jobId,
            oldScheduledAt: existing.scheduledAt,
            newScheduledAt: interview.scheduledAt,
            notifyUserIds: userIds,
          });
        } catch (err) {
          console.error("Team notification failed:", err);
        }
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

// DELETE /api/interviews/[id] - Cancel an interview (kept as a record with status CANCELLED)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    let reason: string | undefined;
    let sendEmail = true;
    try {
      const body = await request.json();
      if (typeof body.reason === "string") reason = body.reason;
      if (body.sendEmail !== undefined) sendEmail = Boolean(body.sendEmail);
    } catch {
      // No body: use defaults
    }

    const interview = await findCompanyInterview(id, user.companyId);
    if (!interview) {
      return NextResponse.json({ success: false, error: "Interview not found" }, { status: 404 });
    }
    if (interview.status === "CANCELLED") {
      return NextResponse.json({ success: true, message: "Interview already cancelled" });
    }

    const applicant = getApplicantContact(interview.application);
    const details = calendarDetails(interview);

    await prisma.$transaction([
      prisma.interview.update({ where: { id }, data: { status: "CANCELLED" } }),
      prisma.activity.create({
        data: {
          entityType: "interview",
          entityId: id,
          action: "interview_cancelled",
          applicationId: interview.applicationId,
          userId: user.id,
          metadata: {
            candidateName: applicant.name,
            jobTitle: details.jobTitle,
            reason: reason || null,
          },
        },
      }),
    ]);

    // Tell the candidate; the .ics removes the entry from their calendar. Must succeed.
    if (sendEmail && applicant.email) {
      const slot = formatInterviewSlot(interview.scheduledAt);
      const emailResult = await sendInterviewCancelledEmail({
        userId: user.id,
        candidateEmail: applicant.email,
        candidateName: applicant.name,
        jobTitle: details.jobTitle,
        interviewDate: slot.date,
        interviewTime: slot.time,
        interviewType: toInterviewMode(interview.type),
        reason,
        companyName: details.companyName,
        companyLogo: interview.application.job.company?.logoUrl || undefined,
        applicationId: interview.applicationId,
        candidateId: interview.application.candidateId || undefined,
        attachments: [buildInterviewIcsAttachment(details, "CANCEL")],
      });

      if (!emailResult.success) {
        await prisma.$transaction([
          prisma.interview.update({ where: { id }, data: { status: interview.status } }),
          prisma.activity.deleteMany({
            where: { entityId: id, entityType: "interview", action: "interview_cancelled" },
          }),
        ]);
        console.error("Failed to send cancellation email:", emailResult.error);
        return NextResponse.json(
          { success: false, error: "Failed to send cancellation notification email. Please try again." },
          { status: 500 }
        );
      }
    }

    // Clear the interviewer's Teams meeting and Outlook event (best effort)
    if (interview.meetingId) {
      const result = await deleteTeamsMeeting(interview.interviewerId, interview.meetingId);
      if (!result.success) console.warn("Could not delete Teams meeting:", result.error);
    }
    if (interview.calendarEventId) {
      await removeInterviewFromCalendar(interview.interviewerId, interview.calendarEventId);
    }

    after(async () => {
      try {
        const userIds = await getUsersToNotifyForJob(interview.application.jobId, user.id);
        await notifyInterviewCancelled({
          interviewId: id,
          applicationId: interview.applicationId,
          candidateName: applicant.name,
          jobTitle: details.jobTitle,
          jobId: interview.application.jobId,
          scheduledAt: interview.scheduledAt,
          cancelledBy: user.fullName,
          notifyUserIds: userIds,
        });
      } catch (err) {
        console.error("Team notification failed:", err);
      }
    });

    return NextResponse.json({
      success: true,
      message:
        sendEmail && applicant.email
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
