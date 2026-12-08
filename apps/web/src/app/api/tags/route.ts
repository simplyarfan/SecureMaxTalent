import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const MAX_TAG_NAME_LENGTH = 40;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_TAG_COLOR = "#6B7280";

// GET /api/tags - Tags for the user's company, with how many candidates carry each
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const tags = await prisma.tag.findMany({
      where: { companyId: user.companyId },
      include: { _count: { select: { candidateTags: true } } },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({
      success: true,
      data: tags.map(({ _count, ...tag }) => ({ ...tag, candidateCount: _count.candidateTags })),
    });
  } catch (error) {
    console.error("Error fetching tags:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch tags" }, { status: 500 });
  }
}

// POST /api/tags - Create a tag for the user's company
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as { name?: unknown; color?: unknown };
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > MAX_TAG_NAME_LENGTH) {
      return NextResponse.json(
        { success: false, error: `Tag name must be 1 to ${MAX_TAG_NAME_LENGTH} characters` },
        { status: 400 }
      );
    }
    const color = typeof body.color === "string" && HEX_COLOR.test(body.color) ? body.color : DEFAULT_TAG_COLOR;

    const tag = await prisma.tag.create({
      data: { name, color, companyId: user.companyId },
    });

    return NextResponse.json({ success: true, data: tag });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ success: false, error: "Tag already exists" }, { status: 409 });
    }
    console.error("Error creating tag:", error);
    return NextResponse.json({ success: false, error: "Failed to create tag" }, { status: 500 });
  }
}
