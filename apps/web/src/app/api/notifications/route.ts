import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cacheAside, cacheDelete, CACHE_TTL } from "@/lib/redis";

// GET /api/notifications - List all notifications for user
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
    const unreadOnly = searchParams.get("unread") === "true";
    const readOnly = searchParams.get("read") === "true";
    const limit = parseInt(searchParams.get("limit") || "20");

    const where: Record<string, unknown> = {
      userId: user.id,
    };

    if (unreadOnly) {
      where.read = false;
    } else if (readOnly) {
      where.read = true;
    }

    // Build cache key based on user and filters
    const filterKey = unreadOnly ? "unread" : readOnly ? "read" : "all";
    const cacheKey = `notifications:${user.id}:${filterKey}:${limit}`;

    const result = await cacheAside(
      cacheKey,
      async () => {
        const [notifications, unreadCount] = await Promise.all([
          prisma.notification.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: limit,
          }),
          prisma.notification.count({
            where: { userId: user.id, read: false },
          }),
        ]);
        return { notifications, unreadCount };
      },
      CACHE_TTL.SHORT // 60 seconds
    );

    return NextResponse.json({
      success: true,
      data: result.notifications,
      unreadCount: result.unreadCount,
    });
  } catch (error) {
    console.error("Error fetching notifications:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch notifications" },
      { status: 500 }
    );
  }
}

// POST /api/notifications/mark-all-read - Mark all notifications as read
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action");

    if (action === "mark-all-read") {
      await prisma.notification.updateMany({
        where: { userId: user.id, read: false },
        data: { read: true },
      });

      // Invalidate notifications cache for this user
      // Every cached list for this user (bell menu and page use different sizes)
      cacheDelete(`notifications:${user.id}:*`).catch(() => {});

      return NextResponse.json({
        success: true,
        message: "All notifications marked as read",
      });
    }

    return NextResponse.json(
      { success: false, error: "Invalid action" },
      { status: 400 }
    );
  } catch (error) {
    console.error("Error updating notifications:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update notifications" },
      { status: 500 }
    );
  }
}
