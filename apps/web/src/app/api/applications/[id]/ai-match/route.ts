import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { calculateAndSaveAIMatchScore } from "@/lib/ai-match";

// POST /api/applications/[id]/ai-match - Calculate and save AI match score for an application
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Verify application exists
    const application = await prisma.application.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Calculate AI match score (this handles both regular candidates and guest applicants)
    const result = await calculateAndSaveAIMatchScore(id);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || "Failed to calculate AI match score" },
        { status: 400 }
      );
    }

    // Fetch the updated AI match score
    const aiMatchScore = await prisma.aIMatchScore.findUnique({
      where: { applicationId: id },
    });

    return NextResponse.json({
      success: true,
      data: aiMatchScore,
    });
  } catch (error) {
    console.error("Error calculating AI match score:", error);
    return NextResponse.json(
      { success: false, error: "Failed to calculate AI match score. Please try again." },
      { status: 500 }
    );
  }
}
