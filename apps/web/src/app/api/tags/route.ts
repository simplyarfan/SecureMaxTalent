import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// GET /api/tags - List all tags
export async function GET() {
  try {
    // Get the first company (for demo purposes)
    const company = await prisma.company.findFirst();
    if (!company) {
      return NextResponse.json({ success: true, data: [] });
    }
    const companyId = company.id;

    const tags = await prisma.tag.findMany({
      where: { companyId },
      include: {
        candidateTags: true,
      },
      orderBy: { name: "asc" },
    });

    const tagsWithCounts = tags.map((tag) => ({
      ...tag,
      candidateCount: tag.candidateTags.length,
    }));

    return NextResponse.json({ success: true, data: tagsWithCounts });
  } catch (error) {
    console.error("Error fetching tags:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch tags" },
      { status: 500 }
    );
  }
}

// POST /api/tags - Create a new tag
export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Get the first company (for demo purposes)
    const company = await prisma.company.findFirst();
    if (!company) {
      return NextResponse.json(
        { success: false, error: "No company found" },
        { status: 400 }
      );
    }
    const companyId = company.id;

    const tag = await prisma.tag.create({
      data: {
        name: body.name,
        color: body.color || "#6B7280",
        companyId,
      },
    });

    return NextResponse.json({ success: true, data: tag });
  } catch (error: any) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { success: false, error: "Tag already exists" },
        { status: 400 }
      );
    }
    console.error("Error creating tag:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create tag" },
      { status: 500 }
    );
  }
}
