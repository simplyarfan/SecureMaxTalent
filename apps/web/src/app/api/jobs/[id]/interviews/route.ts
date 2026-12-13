import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { parseScorecard, canGiveInterviewFeedback } from "@/lib/scorecard";

type RouteParams = { params: Promise<{ id: string }> };

const MAX_INTERVIEWS = 100;

// GET /api/jobs/[id]/interviews - Every interview for this job, soonest first
export async function GET(_req: Request, { params }: RouteParams) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const job = await prisma.job.findUnique({ where: { id }, select: { companyId: true } });
  if (!job || job.companyId !== user.companyId) {
    return NextResponse.json({ success: false, error: "Job not found" }, { status: 404 });
  }

  const interviews = await prisma.interview.findMany({
    where: { application: { jobId: id } },
    orderBy: { scheduledAt: "asc" },
    take: MAX_INTERVIEWS,
    select: {
      id: true,
      type: true,
      status: true,
      scheduledAt: true,
      durationMinutes: true,
      meetingUrl: true,
      location: true,
      interviewerId: true,
      feedback: true,
      interviewer: { select: { fullName: true } },
      application: {
        select: {
          id: true,
          candidate: { select: { id: true, fullName: true } },
          guestApplicant: { select: { id: true, fullName: true } },
        },
      },
    },
  });

  const data = interviews.map((iv) => {
    const person = iv.application.candidate ?? iv.application.guestApplicant;
    return {
      id: iv.id,
      type: iv.type,
      status: iv.status,
      scheduledAt: iv.scheduledAt,
      durationMinutes: iv.durationMinutes,
      meetingUrl: iv.meetingUrl,
      location: iv.location,
      interviewerName: iv.interviewer?.fullName ?? null,
      // Only whether a scorecard exists; the scores themselves are blind (see /api/applications/[id]/feedback)
      isMine: iv.interviewerId === user.id,
      // The interviewer, a hiring manager or an admin can score it
      canScore: canGiveInterviewFeedback(user, iv.interviewerId),
      hasFeedback: parseScorecard(iv.feedback) !== null,
      candidateName: person?.fullName ?? "Candidate",
      // Where "Open" goes: guests have an application page, candidates a profile
      profilePath: iv.application.candidate
        ? `/dashboard/jobs/${id}/applicants/${iv.application.candidate.id}`
        : `/dashboard/jobs/${id}/applications/${iv.application.id}`,
    };
  });

  return NextResponse.json({ success: true, data });
}
