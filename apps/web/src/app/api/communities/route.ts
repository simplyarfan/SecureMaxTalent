import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// GET /api/communities - List all communities
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const communities = await prisma.community.findMany({
      where: { companyId: user.companyId },
      include: {
        members: {
          select: { candidateId: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const allCandidateIds = Array.from(
      new Set(
        communities.flatMap((community) => community.members.map((member) => member.candidateId))
      )
    );

    const candidates = allCandidateIds.length > 0
      ? await prisma.candidate.findMany({
          where: {
            id: { in: allCandidateIds },
            companyId: user.companyId,
          },
          select: {
            id: true,
            fullName: true,
            email: true,
            currentTitle: true,
            location: true,
          },
        })
      : [];

    const candidateMap = new Map(candidates.map((candidate) => [candidate.id, candidate]));

    const communitiesWithStats = communities.map((community) => {
      const memberCandidates = community.members
        .map((member) => candidateMap.get(member.candidateId))
        .filter(
          (candidate): candidate is (typeof candidates)[number] =>
            candidate !== undefined
        );

      return {
        ...community,
        memberCount: community.members.length,
        candidates: memberCandidates,
      };
    });

    return NextResponse.json({ success: true, data: communitiesWithStats });
  } catch (error) {
    console.error("Error fetching communities:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch communities" },
      { status: 500 }
    );
  }
}

// POST /api/communities - Create a new community
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();

    const community = await prisma.community.create({
      data: {
        name: body.name,
        description: body.description,
        color: body.color || "#3B82F6",
        companyId: user.companyId,
        createdById: user.id,
      },
    });

    return NextResponse.json({ success: true, data: community });
  } catch (error) {
    console.error("Error creating community:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create community" },
      { status: 500 }
    );
  }
}
