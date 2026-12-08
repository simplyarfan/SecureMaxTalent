import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// GET /api/applications/[id]/notes - Get all notes for an application
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    // Verify application exists
    const application = await prisma.application.findFirst({
      where: { id, job: { companyId: user.companyId } },
      select: { id: true },
    });

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Get all notes for this application
    const notes = await prisma.note.findMany({
      where: { applicationId: id },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: notes,
    });
  } catch (error) {
    console.error("Error fetching notes:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch notes" },
      { status: 500 }
    );
  }
}

// POST /api/applications/[id]/notes - Add a note to an application
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;
    const body = await request.json();
    const { content, isPrivate = false } = body;

    if (!content || !content.trim()) {
      return NextResponse.json(
        { success: false, error: "Note content is required" },
        { status: 400 }
      );
    }

    // Verify application exists
    const application = await prisma.application.findFirst({
      where: { id, job: { companyId: user.companyId } },
      select: { id: true },
    });

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Create the note
    const note = await prisma.note.create({
      data: {
        applicationId: id,
        userId: user.id,
        content: content.trim(),
        isPrivate,
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
    });

    // Create activity record
    await prisma.activity.create({
      data: {
        applicationId: id,
        userId: user.id,
        action: "NOTE_ADDED",
        entityType: "APPLICATION",
        entityId: id,
        metadata: {
          description: `Note added by ${user.fullName}`,
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: note,
    });
  } catch (error) {
    console.error("Error adding note:", error);
    return NextResponse.json(
      { success: false, error: "Failed to add note" },
      { status: 500 }
    );
  }
}
