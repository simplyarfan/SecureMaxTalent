import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { invalidateCandidateLists } from "@/lib/redis";

type RouteParams = { params: Promise<{ id: string }> };

/** Both the community and the candidate must belong to the user's company. */
async function findCommunityAndCandidate(communityId: string, candidateId: string, companyId: string) {
  const [community, candidate] = await Promise.all([
    prisma.community.findFirst({ where: { id: communityId, companyId }, select: { id: true } }),
    prisma.candidate.findFirst({ where: { id: candidateId, companyId }, select: { id: true } }),
  ]);
  return { community, candidate };
}

// POST /api/communities/[id]/members - Add a candidate to a community
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { candidateId?: unknown };
    const candidateId = typeof body.candidateId === "string" ? body.candidateId : "";
    if (!candidateId) {
      return NextResponse.json({ success: false, error: "candidateId is required" }, { status: 400 });
    }

    const { community, candidate } = await findCommunityAndCandidate(id, candidateId, user.companyId);
    if (!community || !candidate) {
      return NextResponse.json(
        { success: false, error: "Community or candidate not found" },
        { status: 404 }
      );
    }

    const member = await prisma.communityMember.create({
      data: { communityId: id, candidateId, addedById: user.id },
    });

    invalidateCandidateLists(user.companyId).catch(() => {});
    return NextResponse.json({ success: true, data: member });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { success: false, error: "Candidate already in community" },
        { status: 409 }
      );
    }
    console.error("Error adding member:", error);
    return NextResponse.json({ success: false, error: "Failed to add member" }, { status: 500 });
  }
}

// DELETE /api/communities/[id]/members?candidateId=xxx - Remove a candidate from a community
export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const candidateId = new URL(request.url).searchParams.get("candidateId");
    if (!candidateId) {
      return NextResponse.json({ success: false, error: "candidateId is required" }, { status: 400 });
    }

    const { count } = await prisma.communityMember.deleteMany({
      where: { communityId: id, candidateId, community: { companyId: user.companyId } },
    });
    if (count === 0) {
      return NextResponse.json({ success: false, error: "Member not found" }, { status: 404 });
    }

    invalidateCandidateLists(user.companyId).catch(() => {});
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error removing member:", error);
    return NextResponse.json({ success: false, error: "Failed to remove member" }, { status: 500 });
  }
}
