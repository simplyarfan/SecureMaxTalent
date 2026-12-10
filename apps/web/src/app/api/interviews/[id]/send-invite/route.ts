import { NextResponse } from "next/server";

import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createTeamsMeeting } from "@/lib/microsoft-graph";
import { sendInterviewScheduledEmail } from "@/lib/email-service";
import { INVITE_SENT_ACTION } from "@/lib/interview-proposals";
import {
  addInterviewToCalendar,
  buildInterviewIcsAttachment,
  formatDuration,
  formatInterviewSlot,
  getApplicantContact,
  toInterviewMode,
  type InterviewCalendarDetails,
} from "@/lib/interview-service";

const SCHEDULER_ROLES = ["ADMIN", "RECRUITER", "HIRING_MANAGER"];
const MINUTE_MS = 60 * 1000;

// POST /api/interviews/[id]/send-invite
// For an interview the candidate booked in the portal: add a Teams link (video, when the
// sender has Microsoft connected), email the candidate the invite with an .ics, and put it
// on the sender's Outlook calendar.
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  if (!SCHEDULER_ROLES.includes(user.role)) {
    return NextResponse.json({ success: false, error: "You can't send interview invites" }, { status: 403 });
  }
  if (!user.microsoftConnected) {
    return NextResponse.json(
      { success: false, error: "Connect your Microsoft mailbox in Settings to send invites" },
      { status: 400 }
    );
  }

  const { id } = await params;
  const interview = await prisma.interview.findUnique({
    where: { id },
    include: {
      application: {
        include: { candidate: true, guestApplicant: true, job: { include: { company: true } } },
      },
    },
  });
  if (!interview || interview.application.job.companyId !== user.companyId) {
    return NextResponse.json({ success: false, error: "Interview not found" }, { status: 404 });
  }
  if (interview.status !== "SCHEDULED" || interview.scheduledAt.getTime() <= Date.now()) {
    return NextResponse.json({ success: false, error: "This interview isn't upcoming anymore" }, { status: 400 });
  }
  const alreadySent = await prisma.activity.findFirst({
    where: { entityType: "interview", entityId: id, action: INVITE_SENT_ACTION },
    select: { id: true },
  });
  if (alreadySent) {
    return NextResponse.json({ success: false, error: "The invite was already sent" }, { status: 409 });
  }

  const { application } = interview;
  const applicant = getApplicantContact(application);
  if (!applicant.email) {
    return NextResponse.json({ success: false, error: "This candidate has no email address" }, { status: 400 });
  }
  const companyName = application.job.company?.name || "SecureMax";
  const end = new Date(interview.scheduledAt.getTime() + interview.durationMinutes * MINUTE_MS);

  // Teams link for video interviews that don't have a meeting link yet
  let meetingUrl = interview.meetingUrl;
  let meetingId = interview.meetingId;
  if (interview.type === "VIDEO" && !meetingUrl) {
    const result = await createTeamsMeeting(user.id, {
      subject: `Interview: ${applicant.name} - ${application.job.title}`,
      startDateTime: interview.scheduledAt.toISOString(),
      endDateTime: end.toISOString(),
      attendees: [applicant.email],
      description: `Interview for ${application.job.title} position at ${companyName}`,
    });
    if (result.success && result.meeting) {
      meetingUrl = result.meeting.joinUrl;
      meetingId = result.meeting.id;
      // Save it now so a retry after a failed email reuses this meeting
      await prisma.interview.update({ where: { id }, data: { meetingUrl, meetingId } });
    } else {
      console.warn("Failed to create Teams meeting:", result.error);
    }
  }

  const details: InterviewCalendarDetails = {
    interviewId: interview.id,
    applicantName: applicant.name,
    applicantEmail: applicant.email,
    jobTitle: application.job.title,
    companyName,
    type: interview.type,
    start: interview.scheduledAt,
    durationMinutes: interview.durationMinutes,
    meetingUrl,
    location: interview.location,
    organizer: { name: user.fullName, email: user.microsoftEmail || user.email },
  };

  const slot = formatInterviewSlot(interview.scheduledAt);
  const email = await sendInterviewScheduledEmail({
    userId: user.id,
    candidateEmail: applicant.email,
    candidateName: applicant.name,
    jobTitle: application.job.title,
    interviewDate: slot.date,
    interviewTime: slot.time,
    interviewDuration: formatDuration(interview.durationMinutes),
    interviewType: toInterviewMode(interview.type),
    interviewers: [user.fullName],
    meetingLink: meetingUrl || undefined,
    meetingLocation: interview.location || undefined,
    companyName,
    companyLogo: application.job.company?.logoUrl || undefined,
    applicationId: application.id,
    candidateId: application.candidateId || undefined,
    attachments: [buildInterviewIcsAttachment(details)],
  });
  if (!email.success) {
    console.error("Failed to send interview invite:", email.error);
    return NextResponse.json({ success: false, error: "We couldn't send the invite. Please try again." }, { status: 502 });
  }

  const calendarEventId = interview.calendarEventId ?? (await addInterviewToCalendar(user.id, details));

  await prisma.$transaction([
    prisma.interview.update({
      where: { id },
      data: { calendarEventId: calendarEventId ?? null },
    }),
    prisma.activity.create({
      data: {
        entityType: "interview",
        entityId: id,
        action: INVITE_SENT_ACTION,
        applicationId: application.id,
        userId: user.id,
        metadata: { teamsLink: Boolean(meetingUrl) },
      },
    }),
  ]);

  return NextResponse.json({ success: true, data: { meetingUrl } });
}
