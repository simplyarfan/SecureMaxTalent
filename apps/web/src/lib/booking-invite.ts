// Sends the calendar invite for an interview a candidate booked in the portal: makes a
// Teams meeting for video interviews with no link yet, emails the candidate an .ics, and
// adds it to the sender's Outlook calendar. Used by the Send invite button and, right after
// a booking, by the careers site through the internal endpoint.

import prisma from "@/lib/db";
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

const MINUTE_MS = 60 * 1000;

export type BookingInviteResult =
  | { ok: true; meetingUrl: string | null }
  | { ok: false; status: number; error: string };

interface Sender {
  id: string;
  fullName: string;
  email: string;
  microsoftEmail: string | null;
  microsoftConnected: boolean;
  companyId: string;
}

export async function sendBookingInvite(interviewId: string, sender: Sender): Promise<BookingInviteResult> {
  const interview = await prisma.interview.findUnique({
    where: { id: interviewId },
    include: {
      application: {
        include: { candidate: true, guestApplicant: true, job: { include: { company: true } } },
      },
    },
  });
  if (!interview || interview.application.job.companyId !== sender.companyId) {
    return { ok: false, status: 404, error: "Interview not found" };
  }
  if (interview.status !== "SCHEDULED" || interview.scheduledAt.getTime() <= Date.now()) {
    return { ok: false, status: 400, error: "This interview isn't upcoming anymore" };
  }
  const alreadySent = await prisma.activity.findFirst({
    where: { entityType: "interview", entityId: interviewId, action: INVITE_SENT_ACTION },
    select: { id: true },
  });
  if (alreadySent) return { ok: false, status: 409, error: "The invite was already sent" };

  const { application } = interview;
  const applicant = getApplicantContact(application);
  if (!applicant.email) return { ok: false, status: 400, error: "This candidate has no email address" };
  const companyName = application.job.company?.name || "SecureMax";
  const end = new Date(interview.scheduledAt.getTime() + interview.durationMinutes * MINUTE_MS);

  let meetingUrl = interview.meetingUrl;
  // Only a video call with no link yet needs Microsoft, to make the Teams meeting.
  // Everything else is emailed with an .ics, from the system address if need be.
  if (interview.type === "VIDEO" && !meetingUrl && !sender.microsoftConnected) {
    return { ok: false, status: 400, error: "Connect Microsoft in Settings to make the Teams link, or add a meeting link to the interview first." };
  }
  if (interview.type === "VIDEO" && !meetingUrl) {
    const result = await createTeamsMeeting(sender.id, {
      subject: `Interview: ${applicant.name} - ${application.job.title}`,
      startDateTime: interview.scheduledAt.toISOString(),
      endDateTime: end.toISOString(),
      attendees: [applicant.email],
      description: `Interview for ${application.job.title} position at ${companyName}`,
    });
    if (result.success && result.meeting) {
      meetingUrl = result.meeting.joinUrl;
      // Save it now so a retry after a failed email reuses this meeting
      await prisma.interview.update({
        where: { id: interviewId },
        data: { meetingUrl, meetingId: result.meeting.id },
      });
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
    organizer: { name: sender.fullName, email: sender.microsoftEmail || sender.email },
  };

  const slot = formatInterviewSlot(interview.scheduledAt);
  const email = await sendInterviewScheduledEmail({
    userId: sender.id,
    candidateEmail: applicant.email,
    candidateName: applicant.name,
    jobTitle: application.job.title,
    interviewDate: slot.date,
    interviewTime: slot.time,
    interviewDuration: formatDuration(interview.durationMinutes),
    interviewType: toInterviewMode(interview.type),
    interviewers: [sender.fullName],
    meetingLink: meetingUrl || undefined,
    meetingLocation: interview.location || undefined,
    startsAt: new Date(interview.scheduledAt),
    durationMinutes: interview.durationMinutes,
    companyName,
    companyLogo: application.job.company?.logoUrl || undefined,
    applicationId: application.id,
    candidateId: application.candidateId || undefined,
    attachments: [buildInterviewIcsAttachment(details)],
  });
  if (!email.success) {
    console.error("Failed to send interview invite:", email.error);
    return { ok: false, status: 502, error: "We couldn't send the invite. Please try again." };
  }

  const calendarEventId = interview.calendarEventId ?? (await addInterviewToCalendar(sender.id, details));

  await prisma.$transaction([
    prisma.interview.update({ where: { id: interviewId }, data: { calendarEventId: calendarEventId ?? null } }),
    prisma.activity.create({
      data: {
        entityType: "interview",
        entityId: interviewId,
        action: INVITE_SENT_ACTION,
        applicationId: application.id,
        userId: sender.id,
        metadata: { teamsLink: Boolean(meetingUrl) },
      },
    }),
  ]);

  return { ok: true, meetingUrl };
}
