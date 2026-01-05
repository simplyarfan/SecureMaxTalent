import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";

// GET /api/portal/my-profile/education - Get all education entries
export async function GET() {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const education = await prisma.candidateAccountEducation.findMany({
      where: { accountId: session.accountId },
      orderBy: { endDate: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: education,
    });
  } catch (error) {
    console.error("Error fetching education:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch education" },
      { status: 500 }
    );
  }
}

// POST /api/portal/my-profile/education - Add new education entry
export async function POST(request: Request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { institution, degree, field, startDate, endDate, grade, achievements } = body;

    // Validate required fields
    if (!institution || !institution.trim()) {
      return NextResponse.json(
        { success: false, error: "Institution is required" },
        { status: 400 }
      );
    }

    const education = await prisma.candidateAccountEducation.create({
      data: {
        accountId: session.accountId,
        institution: institution.trim(),
        degree: degree?.trim() || null,
        field: field?.trim() || null,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        grade: grade?.trim() || null,
        achievements: Array.isArray(achievements) ? achievements : [],
      },
    });

    return NextResponse.json({
      success: true,
      data: education,
    });
  } catch (error) {
    console.error("Error creating education:", error);
    return NextResponse.json(
      { success: false, error: "Failed to add education" },
      { status: 500 }
    );
  }
}

// PUT /api/portal/my-profile/education - Update all education entries (bulk replace)
export async function PUT(request: Request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { education } = body;

    if (!Array.isArray(education)) {
      return NextResponse.json(
        { success: false, error: "Education must be an array" },
        { status: 400 }
      );
    }

    // Delete existing and create new
    await prisma.$transaction(async (tx) => {
      await tx.candidateAccountEducation.deleteMany({
        where: { accountId: session.accountId },
      });

      if (education.length > 0) {
        await tx.candidateAccountEducation.createMany({
          data: education.map((edu: {
            institution: string;
            degree?: string;
            field?: string;
            startDate?: string;
            endDate?: string;
            grade?: string;
            achievements?: string[];
          }) => ({
            accountId: session.accountId,
            institution: edu.institution?.trim() || "Unknown",
            degree: edu.degree?.trim() || null,
            field: edu.field?.trim() || null,
            startDate: edu.startDate ? new Date(edu.startDate) : null,
            endDate: edu.endDate ? new Date(edu.endDate) : null,
            grade: edu.grade?.trim() || null,
            achievements: Array.isArray(edu.achievements) ? edu.achievements : [],
          })),
        });
      }
    });

    const updatedEducation = await prisma.candidateAccountEducation.findMany({
      where: { accountId: session.accountId },
      orderBy: { endDate: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: updatedEducation,
    });
  } catch (error) {
    console.error("Error updating education:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update education" },
      { status: 500 }
    );
  }
}

// DELETE /api/portal/my-profile/education - Delete education entry by id (query param)
export async function DELETE(request: Request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const educationId = searchParams.get("id");

    if (!educationId) {
      return NextResponse.json(
        { success: false, error: "Education ID is required" },
        { status: 400 }
      );
    }

    // Verify ownership
    const education = await prisma.candidateAccountEducation.findFirst({
      where: {
        id: educationId,
        accountId: session.accountId,
      },
    });

    if (!education) {
      return NextResponse.json(
        { success: false, error: "Education entry not found" },
        { status: 404 }
      );
    }

    await prisma.candidateAccountEducation.delete({
      where: { id: educationId },
    });

    return NextResponse.json({
      success: true,
      message: "Education entry deleted",
    });
  } catch (error) {
    console.error("Error deleting education:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete education" },
      { status: 500 }
    );
  }
}
