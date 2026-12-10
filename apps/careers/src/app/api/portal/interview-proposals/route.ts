import { NextResponse } from "next/server";

import prisma from "@/lib/db";
import { getSession } from "@/lib/portal-auth";
import { BOOKABLE_STATUSES, PROPOSAL_STATUS, openSlots, overlaps } from "@/lib/interview-booking";

export interface PortalProposal {
  id: string;
  applicationId: string;
  jobTitle: string;
  type: string;
  durationMinutes: number;
  slots: string[];
  location: string | null;
  meetingUrl: string | null;
  message: string | null;
  fromName: string;
}

// GET /api/portal/interview-proposals - times offered to the signed-in candidate that they can still book
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });

  const proposals = await prisma.interviewProposal.findMany({
    where: {
      status: PROPOSAL_STATUS.PENDING,
      application: { candidate: { accountId: session.accountId }, status: { in: BOOKABLE_STATUSES } },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      applicationId: true,
      type: true,
      durationMinutes: true,
      slots: true,
      location: true,
      meetingUrl: true,
      message: true,
      interviewerId: true,
      createdBy: { select: { fullName: true } },
      application: { select: { job: { select: { title: true } } } },
    },
  });

  // Hide times the interviewer has since filled with another interview
  const interviewerIds = [...new Set(proposals.map((p) => p.interviewerId))];
  const booked =
    interviewerIds.length > 0
      ? await prisma.interview.findMany({
          where: { interviewerId: { in: interviewerIds }, status: "SCHEDULED", scheduledAt: { gte: new Date() } },
          select: { interviewerId: true, scheduledAt: true, durationMinutes: true },
        })
      : [];

  const data: PortalProposal[] = proposals
    .map((p) => ({
      id: p.id,
      applicationId: p.applicationId,
      jobTitle: p.application.job.title,
      type: p.type,
      durationMinutes: p.durationMinutes,
      slots: openSlots(p.slots).filter(
        (slot) =>
          !booked.some(
            (b) => b.interviewerId === p.interviewerId && overlaps(new Date(slot), p.durationMinutes, b.scheduledAt, b.durationMinutes)
          )
      ),
      location: p.location,
      meetingUrl: p.meetingUrl,
      message: p.message,
      fromName: p.createdBy.fullName,
    }))
    .filter((p) => p.slots.length > 0);

  return NextResponse.json({ success: true, data });
}
