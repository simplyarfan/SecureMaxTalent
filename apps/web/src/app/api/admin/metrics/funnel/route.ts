import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cacheGet, cacheSet } from "@/lib/redis";

const CACHE_TTL = 60; // 1 minute cache

// GET /api/admin/metrics/funnel - Get hiring funnel metrics
export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    // Allow both ADMIN and HIRING_MANAGER to view metrics
    if (user.role !== "ADMIN" && user.role !== "HIRING_MANAGER") {
      return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
    }

    const companyId = user.companyId;
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    // Try cache first
    const cacheKey = `metrics:funnel:${companyId}:${startDate || "all"}:${endDate || "now"}`;
    const cached = await cacheGet<Record<string, unknown>>(cacheKey);
    if (cached) {
      return NextResponse.json({ success: true, data: cached, cached: true });
    }

    const dateFilter: Record<string, unknown> = {};
    if (startDate) {
      dateFilter.gte = new Date(startDate);
    }
    if (endDate) {
      dateFilter.lte = new Date(endDate);
    }

    const stages = [
      "NEW",
      "SCREENING",
      "INTERVIEW",
      "ASSESSMENT",
      "OFFER",
      "HIRED",
      "REJECTED",
    ];

    const statusCounts = await prisma.application.groupBy({
      by: ["status"],
      where: {
        job: { companyId },
        ...(Object.keys(dateFilter).length > 0 && {
          createdAt: dateFilter,
        }),
      },
      _count: true,
    });

    const funnel = stages.map((stage) => {
      const found = statusCounts.find((s) => s.status === stage);
      return {
        stage,
        count: found?._count || 0,
      };
    });

    const total = funnel.reduce((sum, item) => sum + item.count, 0);

    const responseData = {
      funnel: funnel.map((item) => ({
        ...item,
        percentage: total > 0 ? Math.round((item.count / total) * 100 * 10) / 10 : 0,
      })),
      total,
      period: {
        startDate: startDate || "all-time",
        endDate: endDate || "now",
      },
    };

    // Cache the results
    await cacheSet(cacheKey, responseData, CACHE_TTL);

    return NextResponse.json({ success: true, data: responseData });
  } catch (error) {
    console.error("Error fetching funnel metrics:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch metrics" },
      { status: 500 }
    );
  }
}
