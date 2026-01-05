import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";

// GET /api/portal/my-profile/experience - Get all experience entries
export async function GET() {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const experience = await prisma.candidateAccountExperience.findMany({
      where: { accountId: session.accountId },
      orderBy: { endDate: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: experience,
    });
  } catch (error) {
    console.error("Error fetching experience:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch experience" },
      { status: 500 }
    );
  }
}

// POST /api/portal/my-profile/experience - Add new experience entry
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
    const { title, company, location, startDate, endDate, isCurrent, description, achievements, skills } = body;

    // Validate required fields
    if (!title || !title.trim()) {
      return NextResponse.json(
        { success: false, error: "Job title is required" },
        { status: 400 }
      );
    }

    if (!company || !company.trim()) {
      return NextResponse.json(
        { success: false, error: "Company is required" },
        { status: 400 }
      );
    }

    const experience = await prisma.candidateAccountExperience.create({
      data: {
        accountId: session.accountId,
        title: title.trim(),
        company: company.trim(),
        location: location?.trim() || null,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        isCurrent: Boolean(isCurrent),
        description: description?.trim() || null,
        achievements: Array.isArray(achievements) ? achievements : [],
        skills: Array.isArray(skills) ? skills : [],
      },
    });

    return NextResponse.json({
      success: true,
      data: experience,
    });
  } catch (error) {
    console.error("Error creating experience:", error);
    return NextResponse.json(
      { success: false, error: "Failed to add experience" },
      { status: 500 }
    );
  }
}

// PUT /api/portal/my-profile/experience - Update all experience entries (bulk replace)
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
    const { experience } = body;

    if (!Array.isArray(experience)) {
      return NextResponse.json(
        { success: false, error: "Experience must be an array" },
        { status: 400 }
      );
    }

    // Delete existing and create new
    await prisma.$transaction(async (tx) => {
      await tx.candidateAccountExperience.deleteMany({
        where: { accountId: session.accountId },
      });

      if (experience.length > 0) {
        await tx.candidateAccountExperience.createMany({
          data: experience.map((exp: {
            title: string;
            company: string;
            location?: string;
            startDate?: string;
            endDate?: string;
            isCurrent?: boolean;
            description?: string;
            achievements?: string[];
            skills?: string[];
          }) => ({
            accountId: session.accountId,
            title: exp.title?.trim() || "Unknown",
            company: exp.company?.trim() || "Unknown",
            location: exp.location?.trim() || null,
            startDate: exp.startDate ? new Date(exp.startDate) : null,
            endDate: exp.endDate ? new Date(exp.endDate) : null,
            isCurrent: Boolean(exp.isCurrent),
            description: exp.description?.trim() || null,
            achievements: Array.isArray(exp.achievements) ? exp.achievements : [],
            skills: Array.isArray(exp.skills) ? exp.skills : [],
          })),
        });
      }
    });

    const updatedExperience = await prisma.candidateAccountExperience.findMany({
      where: { accountId: session.accountId },
      orderBy: { endDate: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: updatedExperience,
    });
  } catch (error) {
    console.error("Error updating experience:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update experience" },
      { status: 500 }
    );
  }
}

// DELETE /api/portal/my-profile/experience - Delete experience entry by id (query param)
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
    const experienceId = searchParams.get("id");

    if (!experienceId) {
      return NextResponse.json(
        { success: false, error: "Experience ID is required" },
        { status: 400 }
      );
    }

    // Verify ownership
    const experience = await prisma.candidateAccountExperience.findFirst({
      where: {
        id: experienceId,
        accountId: session.accountId,
      },
    });

    if (!experience) {
      return NextResponse.json(
        { success: false, error: "Experience entry not found" },
        { status: 404 }
      );
    }

    await prisma.candidateAccountExperience.delete({
      where: { id: experienceId },
    });

    return NextResponse.json({
      success: true,
      message: "Experience entry deleted",
    });
  } catch (error) {
    console.error("Error deleting experience:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete experience" },
      { status: 500 }
    );
  }
}
