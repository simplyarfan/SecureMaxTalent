import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { cacheAside, CACHE_TTL } from "@/lib/redis";

// GET /api/activities - List recent activities
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get("limit") || "20");
    const entityType = searchParams.get("entityType");
    const applicationId = searchParams.get("applicationId");

    const where: Record<string, unknown> = {};

    if (entityType) {
      where.entityType = entityType;
    }
    if (applicationId) {
      where.applicationId = applicationId;
    }

    // Build cache key based on filters
    const cacheKey = `activities:${entityType || "all"}:${applicationId || "all"}:${limit}`;

    const activities = await cacheAside(
      cacheKey,
      async () => {
        return prisma.activity.findMany({
          where,
          include: {
            user: {
              select: { id: true, fullName: true, avatarUrl: true },
            },
          },
          orderBy: { createdAt: "desc" },
          take: limit,
        });
      },
      CACHE_TTL.TINY // 30 seconds
    );

    return NextResponse.json({ success: true, data: activities });
  } catch (error) {
    console.error("Error fetching activities:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch activities" },
      { status: 500 }
    );
  }
}
