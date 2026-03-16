import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { cacheAside, CACHE_TTL } from "@/lib/redis";
import { getCurrentUser } from "@/lib/auth";

// GET /api/activities - List recent activities
export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const requestedLimit = parseInt(searchParams.get("limit") || "20", 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 100)
      : 20;
    const entityType = searchParams.get("entityType");
    const applicationId = searchParams.get("applicationId");

    const where: Record<string, unknown> = {
      OR: [
        { application: { job: { companyId: user.companyId } } },
        { user: { companyId: user.companyId } },
      ],
    };

    if (entityType) {
      where.entityType = entityType;
    }
    if (applicationId) {
      where.applicationId = applicationId;
    }

    // Build cache key based on filters
    const cacheKey = `activities:${user.companyId}:${entityType || "all"}:${applicationId || "all"}:${limit}`;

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
      CACHE_TTL.MEDIUM // 5 minutes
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
