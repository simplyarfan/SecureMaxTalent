import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { invalidateCandidateLists } from "@/lib/redis";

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
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const { id: candidateId } = await params;

    const candidate = await prisma.candidate.findFirst({
      where: { id: candidateId, companyId: user.companyId },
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
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const { id: candidateId } = await params;
    const body = (await request.json().catch(() => ({}))) as { tagId?: unknown };
    const tagId = typeof body.tagId === "string" ? body.tagId : "";

    if (!tagId) {
      return NextResponse.json(
        { success: false, error: "Tag ID required" },
        { status: 400 }
      );
    }

    // The candidate and the tag must both belong to the user's company.
    const [candidate, tag] = await Promise.all([
      prisma.candidate.findFirst({ where: { id: candidateId, companyId: user.companyId }, select: { id: true } }),
      prisma.tag.findFirst({ where: { id: tagId, companyId: user.companyId }, select: { id: true } }),
    ]);
    if (!candidate || !tag) {
      return NextResponse.json({ success: false, error: "Candidate or tag not found" }, { status: 404 });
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
      data: { candidateId, tagId, addedById: user.id },
    });

    invalidateCandidateLists(user.companyId).catch(() => {});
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
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const { id: candidateId } = await params;
    const { searchParams } = new URL(request.url);
    const tagId = searchParams.get("tagId");

    if (!tagId) {
      return NextResponse.json(
        { success: false, error: "Tag ID required" },
        { status: 400 }
      );
    }

    const candidate = await prisma.candidate.findFirst({
      where: { id: candidateId, companyId: user.companyId },
      select: { id: true },
    });
    if (!candidate) {
      return NextResponse.json({ success: false, error: "Candidate not found" }, { status: 404 });
    }

    const { count } = await prisma.candidateTag.deleteMany({ where: { candidateId, tagId } });
    if (count === 0) {
      return NextResponse.json({ success: false, error: "Tag not found on this candidate" }, { status: 404 });
    }

    invalidateCandidateLists(user.companyId).catch(() => {});
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error removing tag:", error);
    return NextResponse.json(
      { success: false, error: "Failed to remove tag" },
      { status: 500 }
    );
  }
}
