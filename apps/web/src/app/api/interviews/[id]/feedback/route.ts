import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { canGiveInterviewFeedback, interviewHasBeenHeld, recommendationScore, validateScorecardInput, type Scorecard } from "@/lib/scorecard";

type RouteParams = { params: Promise<{ id: string }> };

// POST /api/interviews/[id]/feedback - The interviewer, a hiring manager or an admin submits the scorecard
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const interview = await prisma.interview.findUnique({
      where: { id },
      select: {
        id: true,
        interviewerId: true,
        status: true,
        scheduledAt: true,
        applicationId: true,
        application: { select: { job: { select: { companyId: true } } } },
      },
    });
    if (!interview || interview.application.job.companyId !== user.companyId) {
      return NextResponse.json({ success: false, error: "Interview not found" }, { status: 404 });
    }
    if (!canGiveInterviewFeedback(user, interview.interviewerId)) {
      return NextResponse.json(
        { success: false, error: "Only the interviewer, a hiring manager or an admin can submit this feedback" },
        { status: 403 }
      );
    }
    if (interview.status === "CANCELLED") {
      return NextResponse.json({ success: false, error: "This interview was cancelled" }, { status: 400 });
    }
    if (!interviewHasBeenHeld(interview)) {
      return NextResponse.json(
        { success: false, error: "Feedback opens once the interview has started" },
        { status: 400 }
      );
    }

    const parsed = validateScorecardInput(await request.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 });

    const scorecard: Scorecard = {
      version: 1,
      ...parsed.value,
      submittedAt: new Date().toISOString(),
      submittedById: user.id,
    };

    await prisma.$transaction([
      prisma.interview.update({
        where: { id },
        data: {
          feedback: scorecard as unknown as Prisma.InputJsonValue,
          rating: recommendationScore(scorecard.recommendation),
          status: interview.status === "NO_SHOW" ? "NO_SHOW" : "COMPLETED",
        },
      }),
      prisma.activity.create({
        data: {
          entityType: "interview",
          entityId: id,
          action: "interview_feedback_submitted",
          applicationId: interview.applicationId,
          userId: user.id,
          metadata: { recommendation: scorecard.recommendation },
        },
      }),
    ]);

    return NextResponse.json({ success: true, data: scorecard });
  } catch (error) {
    console.error("Error saving interview feedback:", error);
    return NextResponse.json({ success: false, error: "Failed to save feedback" }, { status: 500 });
  }
}
