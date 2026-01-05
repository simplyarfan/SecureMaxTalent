import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// Preset tags that are always available
const PRESET_TAGS = [
  { name: "Top Candidate", color: "#059669" },
  { name: "Strong Technical", color: "#2563EB" },
  { name: "Great Culture Fit", color: "#7C3AED" },
  { name: "Needs Follow-up", color: "#F59E0B" },
  { name: "Referral", color: "#EC4899" },
  { name: "Returning Candidate", color: "#6366F1" },
  { name: "Fast Hire", color: "#10B981" },
  { name: "Salary Concern", color: "#EF4444" },
];

// GET /api/candidates/[id]/tags - Get available tags
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: candidateId } = await params;

    // Get company from candidate
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
      select: { companyId: true },
    });

    if (!candidate) {
      return NextResponse.json(
        { success: false, error: "Candidate not found" },
        { status: 404 }
      );
    }

    // Get or create preset tags for the company
    const existingTags = await prisma.tag.findMany({
      where: { companyId: candidate.companyId },
    });

    // Create missing preset tags
    const existingNames = new Set(existingTags.map((t) => t.name));
    const tagsToCreate = PRESET_TAGS.filter((p) => !existingNames.has(p.name));

    if (tagsToCreate.length > 0) {
      await prisma.tag.createMany({
        data: tagsToCreate.map((t) => ({
          name: t.name,
          color: t.color,
          companyId: candidate.companyId,
        })),
      });
    }

    // Fetch all tags again
    const allTags = await prisma.tag.findMany({
      where: { companyId: candidate.companyId },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ success: true, data: allTags });
  } catch (error) {
    console.error("Error fetching tags:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch tags" },
      { status: 500 }
    );
  }
}

// POST /api/candidates/[id]/tags - Add tag to candidate
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: candidateId } = await params;
    const body = await request.json();
    const { tagId } = body;

    if (!tagId) {
      return NextResponse.json(
        { success: false, error: "Tag ID required" },
        { status: 400 }
      );
    }

    // Check if already tagged
    const existing = await prisma.candidateTag.findUnique({
      where: {
        candidateId_tagId: { candidateId, tagId },
      },
    });

    if (existing) {
      return NextResponse.json(
        { success: false, error: "Tag already applied" },
        { status: 400 }
      );
    }

    // Create candidate tag
    await prisma.candidateTag.create({
      data: { candidateId, tagId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error adding tag:", error);
    return NextResponse.json(
      { success: false, error: "Failed to add tag" },
      { status: 500 }
    );
  }
}

// DELETE /api/candidates/[id]/tags?tagId=xxx - Remove tag from candidate
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: candidateId } = await params;
    const { searchParams } = new URL(request.url);
    const tagId = searchParams.get("tagId");

    if (!tagId) {
      return NextResponse.json(
        { success: false, error: "Tag ID required" },
        { status: 400 }
      );
    }

    await prisma.candidateTag.delete({
      where: {
        candidateId_tagId: { candidateId, tagId },
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error removing tag:", error);
    return NextResponse.json(
      { success: false, error: "Failed to remove tag" },
      { status: 500 }
    );
  }
}
