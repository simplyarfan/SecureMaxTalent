import { NextResponse } from "next/server";

import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { PROPOSAL_STATUS } from "@/lib/interview-proposals";

// DELETE /api/interview-proposals/[id] - withdraw offered times the candidate hasn't booked yet
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const proposal = await prisma.interviewProposal.findUnique({
    where: { id },
    select: { id: true, status: true, applicationId: true, application: { select: { job: { select: { companyId: true } } } } },
  });
  if (!proposal || proposal.application.job.companyId !== user.companyId) {
    return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  }
  if (proposal.status !== PROPOSAL_STATUS.PENDING) {
    return NextResponse.json({ success: false, error: "These times were already booked or withdrawn" }, { status: 409 });
  }

  await prisma.$transaction([
    prisma.interviewProposal.update({ where: { id }, data: { status: PROPOSAL_STATUS.CANCELLED } }),
    prisma.activity.create({
      data: {
        entityType: "interview_proposal",
        entityId: id,
        action: "interview_times_withdrawn",
        applicationId: proposal.applicationId,
        userId: user.id,
      },
    }),
  ]);

  return NextResponse.json({ success: true });
}
