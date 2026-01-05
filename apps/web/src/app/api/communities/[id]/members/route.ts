import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// POST /api/communities/[id]/members - Add candidate to community
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    // Get the first user (for demo purposes)
    const user = await prisma.user.findFirst();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "No user found" },
        { status: 400 }
      );
    }
    const addedById = user.id;

    const member = await prisma.communityMember.create({
      data: {
        communityId: id,
        candidateId: body.candidateId,
        addedById,
      },
    });

    return NextResponse.json({ success: true, data: member });
  } catch (error: any) {
    // Handle duplicate entry
    if (error.code === "P2002") {
      return NextResponse.json(
        { success: false, error: "Candidate already in community" },
        { status: 400 }
      );
    }
    console.error("Error adding member:", error);
    return NextResponse.json(
      { success: false, error: "Failed to add member" },
      { status: 500 }
    );
  }
}

// DELETE /api/communities/[id]/members - Remove candidate from community
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const candidateId = searchParams.get("candidateId");

    if (!candidateId) {
      return NextResponse.json(
        { success: false, error: "candidateId is required" },
        { status: 400 }
      );
    }

    await prisma.communityMember.delete({
      where: {
        communityId_candidateId: {
          communityId: id,
          candidateId,
        },
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error removing member:", error);
    return NextResponse.json(
      { success: false, error: "Failed to remove member" },
      { status: 500 }
    );
  }
}
