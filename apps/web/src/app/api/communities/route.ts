import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// GET /api/communities - List all communities
export async function GET() {
  try {
    // Get the first company (for demo purposes)
    const company = await prisma.company.findFirst();
    if (!company) {
      return NextResponse.json({ success: true, data: [] });
    }
    const companyId = company.id;

    const communities = await prisma.community.findMany({
      where: { companyId },
      include: {
        members: true,
      },
      orderBy: { createdAt: "desc" },
    });

    // Get member details and stats for each community
    const communitiesWithStats = await Promise.all(
      communities.map(async (community) => {
        const memberDetails = await prisma.communityMember.findMany({
          where: { communityId: community.id },
        });

        // Get candidate info for members
        const candidateIds = memberDetails.map((m) => m.candidateId);
        const candidates = await prisma.candidate.findMany({
          where: { id: { in: candidateIds } },
          select: {
            id: true,
            fullName: true,
            email: true,
            currentTitle: true,
            location: true,
          },
        });

        return {
          ...community,
          memberCount: community.members.length,
          candidates,
        };
      })
    );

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
    const body = await request.json();

    // Get the first company and user (for demo purposes)
    const company = await prisma.company.findFirst();
    if (!company) {
      return NextResponse.json(
        { success: false, error: "No company found" },
        { status: 400 }
      );
    }
    const user = await prisma.user.findFirst({ where: { companyId: company.id } });
    if (!user) {
      return NextResponse.json(
        { success: false, error: "No user found" },
        { status: 400 }
      );
    }
    const companyId = company.id;
    const createdById = user.id;

    const community = await prisma.community.create({
      data: {
        name: body.name,
        description: body.description,
        color: body.color || "#3B82F6",
        companyId,
        createdById,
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
