import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// GET /api/communities/[id] - Get community details
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const community = await prisma.community.findUnique({
      where: { id },
      include: {
        members: true,
      },
    });

    if (!community) {
      return NextResponse.json(
        { success: false, error: "Community not found" },
        { status: 404 }
      );
    }

    // Get full candidate details for members
    const candidateIds = community.members.map((m) => m.candidateId);
    const candidates = await prisma.candidate.findMany({
      where: { id: { in: candidateIds } },
      include: {
        applications: {
          include: {
            job: { select: { id: true, title: true } },
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        ...community,
        memberCount: community.members.length,
        candidates,
      },
    });
  } catch (error) {
    console.error("Error fetching community:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch community" },
      { status: 500 }
    );
  }
}

// PATCH /api/communities/[id] - Update community
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const community = await prisma.community.update({
      where: { id },
      data: {
        ...(body.name && { name: body.name }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.color && { color: body.color }),
      },
    });

    return NextResponse.json({ success: true, data: community });
  } catch (error) {
    console.error("Error updating community:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update community" },
      { status: 500 }
    );
  }
}

// DELETE /api/communities/[id] - Delete community
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    await prisma.community.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting community:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete community" },
      { status: 500 }
    );
  }
}
