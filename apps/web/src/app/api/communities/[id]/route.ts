import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

type RouteParams = { params: Promise<{ id: string }> };

function unauthorized() {
  return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
}

function notFound() {
  return NextResponse.json({ success: false, error: "Community not found" }, { status: 404 });
}

// GET /api/communities/[id] - Community details with its candidates
export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();

    const { id } = await params;
    const community = await prisma.community.findFirst({
      where: { id, companyId: user.companyId },
      include: { members: true },
    });
    if (!community) return notFound();

    const candidates = await prisma.candidate.findMany({
      where: {
        id: { in: community.members.map((m) => m.candidateId) },
        companyId: user.companyId,
      },
      include: {
        applications: {
          include: { job: { select: { id: true, title: true } } },
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: { ...community, memberCount: community.members.length, candidates },
    });
  } catch (error) {
    console.error("Error fetching community:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch community" },
      { status: 500 }
    );
  }
}

// PATCH /api/communities/[id] - Rename, describe or recolour a community
export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();

    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as {
      name?: unknown;
      description?: unknown;
      color?: unknown;
    };

    const data: Prisma.CommunityUpdateInput = {};
    if (body.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name || name.length > MAX_NAME_LENGTH) {
        return NextResponse.json(
          { success: false, error: `Name must be 1 to ${MAX_NAME_LENGTH} characters` },
          { status: 400 }
        );
      }
      data.name = name;
    }
    if (body.description !== undefined) {
      const description = typeof body.description === "string" ? body.description.trim() : "";
      if (description.length > MAX_DESCRIPTION_LENGTH) {
        return NextResponse.json(
          { success: false, error: `Description must be under ${MAX_DESCRIPTION_LENGTH} characters` },
          { status: 400 }
        );
      }
      data.description = description || null;
    }
    if (body.color !== undefined) {
      if (typeof body.color !== "string" || !HEX_COLOR.test(body.color)) {
        return NextResponse.json({ success: false, error: "Invalid colour" }, { status: 400 });
      }
      data.color = body.color;
    }

    const { count } = await prisma.community.updateMany({
      where: { id, companyId: user.companyId },
      data: data as Prisma.CommunityUpdateManyMutationInput,
    });
    if (count === 0) return notFound();

    const community = await prisma.community.findUnique({ where: { id } });
    return NextResponse.json({ success: true, data: community });
  } catch (error) {
    console.error("Error updating community:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update community" },
      { status: 500 }
    );
  }
}

// DELETE /api/communities/[id] - Delete a community (candidates are kept)
export async function DELETE(_request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();

    const { id } = await params;
    const { count } = await prisma.community.deleteMany({
      where: { id, companyId: user.companyId },
    });
    if (count === 0) return notFound();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting community:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete community" },
      { status: 500 }
    );
  }
}
