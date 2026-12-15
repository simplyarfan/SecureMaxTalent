import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canGiveInterviewFeedback, interviewHasBeenHeld, owesFeedback, visibleScorecards } from "@/lib/scorecard";

type RouteParams = { params: Promise<{ id: string }> };

// GET /api/applications/[id]/feedback - Scorecards for an application, blind until you submit yours
export async function GET(_req: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const application = await prisma.application.findUnique({
      where: { id },
      select: { job: { select: { companyId: true } } },
    });
    if (!application || application.job.companyId !== user.companyId) {
      return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });
    }

    const interviews = await prisma.interview.findMany({
      where: { applicationId: id, status: { not: "CANCELLED" } },
      orderBy: { scheduledAt: "asc" },
      select: {
        id: true,
        type: true,
        status: true,
        scheduledAt: true,
        interviewerId: true,
        feedback: true,
        interviewer: { select: { id: true, fullName: true, avatarUrl: true } },
      },
    });

    const visible = visibleScorecards(interviews, user.id);
    const data = interviews.map((iv, i) => ({
      interviewId: iv.id,
      type: iv.type,
      status: iv.status,
      scheduledAt: iv.scheduledAt,
      interviewer: iv.interviewer,
      isMine: iv.interviewerId === user.id,
      held: interviewHasBeenHeld(iv),
      canSubmit: canGiveInterviewFeedback(user, iv.interviewerId) && interviewHasBeenHeld(iv),
      scorecard: visible[i].scorecard,
      hidden: visible[i].hidden,
    }));

    return NextResponse.json({ success: true, data, blind: owesFeedback(interviews, user.id) });
  } catch (error) {
    console.error("Error loading feedback:", error);
    return NextResponse.json({ success: false, error: "Failed to load feedback" }, { status: 500 });
  }
}
