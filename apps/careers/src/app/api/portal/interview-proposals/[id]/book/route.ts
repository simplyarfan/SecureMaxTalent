import { NextResponse, after } from "next/server";

import prisma from "@/lib/db";
import { getSession } from "@/lib/portal-auth";
import { getUsersToNotifyForJob } from "@/lib/notifications";
import { BOOKABLE_STATUSES, PROPOSAL_STATUS, openSlots, overlaps } from "@/lib/interview-booking";
import { requestBookingInvite } from "@/lib/booking-invite";

class BookingError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

// POST /api/portal/interview-proposals/[id]/book - the candidate picks one of the offered times
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });

  const { id } = await params;
  let slot = "";
  try {
    const body: { slot?: unknown } = await request.json();
    slot = typeof body.slot === "string" ? body.slot : "";
  } catch {
    // handled below
  }
  if (!slot) return NextResponse.json({ success: false, error: "Pick a time first" }, { status: 400 });

  try {
    const booked = await prisma.$transaction(async (tx) => {
      const proposal = await tx.interviewProposal.findUnique({
        where: { id },
        include: {
          application: {
            select: {
              id: true,
              status: true,
              jobId: true,
              candidate: { select: { accountId: true, fullName: true } },
              job: { select: { title: true } },
            },
          },
        },
      });
      if (!proposal || proposal.application.candidate?.accountId !== session.accountId) {
        throw new BookingError("We couldn't find those times", 404);
      }
      if (proposal.status !== PROPOSAL_STATUS.PENDING || !BOOKABLE_STATUSES.includes(proposal.application.status)) {
        throw new BookingError("These times are no longer available", 409);
      }
      const chosen = openSlots(proposal.slots).find((s) => new Date(s).getTime() === new Date(slot).getTime());
      if (!chosen) throw new BookingError("That time isn't available anymore. Please pick another.", 409);
      const start = new Date(chosen);

      // The interviewer may have filled the slot since the times were offered
      const dayMs = 24 * 60 * 60 * 1000;
      const nearby = await tx.interview.findMany({
        where: {
          interviewerId: proposal.interviewerId,
          status: "SCHEDULED",
          scheduledAt: { gte: new Date(start.getTime() - dayMs), lte: new Date(start.getTime() + dayMs) },
        },
        select: { scheduledAt: true, durationMinutes: true },
      });
      if (nearby.some((i) => overlaps(start, proposal.durationMinutes, i.scheduledAt, i.durationMinutes))) {
        throw new BookingError("That time was just taken. Please pick another.", 409);
      }

      // Claim the proposal first so two tabs can't both book it
      const claimed = await tx.interviewProposal.updateMany({
        where: { id, status: PROPOSAL_STATUS.PENDING },
        data: { status: PROPOSAL_STATUS.BOOKED },
      });
      if (claimed.count !== 1) throw new BookingError("These times are no longer available", 409);

      const interview = await tx.interview.create({
        data: {
          applicationId: proposal.applicationId,
          interviewerId: proposal.interviewerId,
          type: proposal.type,
          scheduledAt: start,
          durationMinutes: proposal.durationMinutes,
          meetingUrl: proposal.meetingUrl,
          location: proposal.location,
          status: "SCHEDULED",
          notes: "Booked by the candidate",
        },
      });
      await tx.interviewProposal.update({ where: { id }, data: { interviewId: interview.id } });
      if (proposal.application.status !== "INTERVIEW") {
        await tx.application.update({ where: { id: proposal.applicationId }, data: { status: "INTERVIEW" } });
        await tx.activity.create({
          data: {
            entityType: "application",
            entityId: proposal.applicationId,
            action: "STATUS_CHANGED_TO_INTERVIEW",
            applicationId: proposal.applicationId,
            metadata: { from: proposal.application.status, by: "candidate_booking" },
          },
        });
      }
      await tx.activity.create({
        data: {
          entityType: "interview",
          entityId: interview.id,
          action: "interview_booked_by_candidate",
          applicationId: proposal.applicationId,
          metadata: { scheduledAt: start.toISOString(), proposalId: id },
        },
      });

      return {
        interview,
        interviewerId: proposal.interviewerId,
        jobId: proposal.application.jobId,
        jobTitle: proposal.application.job.title,
        candidateName: proposal.application.candidate?.fullName ?? "A candidate",
      };
    });

    after(async () => {
      // Teams meeting + calendar invite, sent from the mailbox of whoever offered the times
      await requestBookingInvite(booked.interview.id);
      try {
        const teamIds = await getUsersToNotifyForJob(booked.jobId);
        const userIds = [...new Set([booked.interviewerId, ...teamIds])];
        await prisma.notification.createMany({
          data: userIds.map((userId) => ({
            userId,
            type: "INTERVIEW_SCHEDULED" as const,
            title: "Interview booked",
            message: `${booked.candidateName} booked their ${booked.jobTitle} interview.`,
            actionUrl: `/dashboard/jobs/${booked.jobId}?tab=interviews`,
            metadata: { interviewId: booked.interview.id },
          })),
        });
      } catch (err) {
        console.error("Booking notification failed:", err);
      }
    });

    return NextResponse.json({
      success: true,
      data: { interviewId: booked.interview.id, scheduledAt: booked.interview.scheduledAt },
    });
  } catch (err) {
    if (err instanceof BookingError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("Booking failed:", err);
    return NextResponse.json({ success: false, error: "We couldn't book that time. Please try again." }, { status: 500 });
  }
}
