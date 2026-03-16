import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cacheAside, CACHE_TTL } from "@/lib/redis";

// GET /api/emails - Get email logs/history
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const candidateId = searchParams.get("candidateId");
    const applicationId = searchParams.get("applicationId");
    const templateType = searchParams.get("templateType");
    const status = searchParams.get("status");
    const page = parseInt(searchParams.get("page") || "1");
    const limit = parseInt(searchParams.get("limit") || "20");
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (candidateId) {
      where.candidateId = candidateId;
    }

    if (applicationId) {
      where.applicationId = applicationId;
    }

    if (templateType) {
      where.templateType = templateType;
    }

    if (status) {
      where.status = status;
    }

    // Build cache key based on filters
    const cacheKey = `emails:${candidateId || "all"}:${applicationId || "all"}:${templateType || "all"}:${status || "all"}:${page}:${limit}`;

    const result = await cacheAside(
      cacheKey,
      async () => {
        const [emails, total] = await Promise.all([
          prisma.emailLog.findMany({
            where,
            include: {
              sentBy: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
              candidate: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
              application: {
                include: {
                  job: {
                    select: {
                      id: true,
                      title: true,
                    },
                  },
                },
              },
            },
            orderBy: {
              sentAt: "desc",
            },
            skip,
            take: limit,
          }),
          prisma.emailLog.count({ where }),
        ]);
        return { emails, total };
      },
      CACHE_TTL.MEDIUM // 5 minutes
    );

    return NextResponse.json({
      success: true,
      data: result.emails,
      pagination: {
        page,
        limit,
        total: result.total,
        pages: Math.ceil(result.total / limit),
      },
    });
  } catch (error) {
    console.error("List emails error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch email logs" },
      { status: 500 }
    );
  }
}
