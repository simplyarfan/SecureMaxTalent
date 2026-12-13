import { NextResponse } from "next/server";
import { NotificationType } from "@prisma/client";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";
import { getUsersToNotifyForJob } from "@/lib/notifications";
import { cacheInvalidatePattern } from "@/lib/redis";

const DECISIONS = { accept: "ACCEPTED", decline: "DECLINED" } as const;
type Decision = keyof typeof DECISIONS;

// POST /api/portal/applications/[applicationId]/offer - The candidate accepts or declines their offer
export async function POST(request: Request, { params }: { params: Promise<{ applicationId: string }> }) {
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });

    const { applicationId } = await params;
    const body = (await request.json().catch(() => ({}))) as { decision?: unknown };
    const decision = body.decision as Decision;
    if (!(decision in DECISIONS)) {
      return NextResponse.json({ success: false, error: "Choose accept or decline" }, { status: 400 });
    }

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: {
        id: true,
        status: true,
        jobId: true,
        candidate: { select: { accountId: true, fullName: true } },
        job: { select: { title: true } },
        offer: { select: { id: true, status: true } },
      },
    });
    // Only the candidate's own application, and only an offer that was sent to them
    if (!application || application.candidate?.accountId !== session.accountId) {
      return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });
    }
    if (!application.offer || application.offer.status !== "SENT" || application.status !== "OFFER") {
      return NextResponse.json({ success: false, error: "There's no open offer to answer" }, { status: 400 });
    }

    const status = DECISIONS[decision];
    const candidateName = application.candidate.fullName;
    await prisma.$transaction([
      prisma.offer.update({ where: { id: application.offer.id }, data: { status, respondedAt: new Date() } }),
      prisma.activity.create({
        data: {
          applicationId,
          action: status === "ACCEPTED" ? "OFFER_ACCEPTED" : "OFFER_DECLINED",
          entityType: "APPLICATION",
          entityId: applicationId,
          metadata: { offerId: application.offer.id, respondedBy: "candidate" },
        },
      }),
    ]);

    // Tell the hiring team straight away
    const userIds = await getUsersToNotifyForJob(application.jobId);
    if (userIds.length > 0) {
      await prisma.notification.createMany({
        data: userIds.map((userId) => ({
          userId,
          type: status === "ACCEPTED" ? NotificationType.OFFER_ACCEPTED : NotificationType.OFFER_DECLINED,
          title: status === "ACCEPTED" ? "Offer accepted" : "Offer declined",
          message:
            status === "ACCEPTED"
              ? `${candidateName} accepted the offer for ${application.job.title}. You can now mark them as hired.`
              : `${candidateName} declined the offer for ${application.job.title}.`,
          actionUrl: `/dashboard/jobs/${application.jobId}/applicants/${applicationId}`,
          metadata: { applicationId, jobId: application.jobId },
        })),
      });
      for (const userId of userIds) {
        cacheInvalidatePattern(`notifications:${userId}:*`).catch(() => {});
      }
    }

    return NextResponse.json({ success: true, data: { status } });
  } catch (error) {
    console.error("Offer response failed:", error);
    return NextResponse.json({ success: false, error: "We couldn't save your answer. Please try again." }, { status: 500 });
  }
}
