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
          select: { candidateId: true, addedAt: true },
          orderBy: { addedAt: "desc" },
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
      const memberCandidates = community.members.flatMap((member) => {
        const candidate = candidateMap.get(member.candidateId);
        return candidate ? [{ ...candidate, addedAt: member.addedAt }] : [];
      });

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
const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_COLOR = "#3B82F6";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as { name?: unknown; description?: unknown; color?: unknown };
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > MAX_NAME_LENGTH) {
      return NextResponse.json(
        { success: false, error: `Name must be 1 to ${MAX_NAME_LENGTH} characters` },
        { status: 400 }
      );
    }
    const description =
      typeof body.description === "string" ? body.description.trim().slice(0, MAX_DESCRIPTION_LENGTH) || null : null;
    const color = typeof body.color === "string" && HEX_COLOR.test(body.color) ? body.color : DEFAULT_COLOR;

    const community = await prisma.community.create({
      data: {
        name,
        description,
        color,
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
