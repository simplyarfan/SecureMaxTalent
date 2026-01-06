import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getOnlineUsers } from "@/lib/redis";

// GET /api/presence/online - Get all online users in the company
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || !user.companyId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Only ADMIN and HIRING_MANAGER can see online status
    if (user.role !== "ADMIN" && user.role !== "HIRING_MANAGER") {
      return NextResponse.json(
        { success: false, error: "Access denied" },
        { status: 403 }
      );
    }

    const onlineUserIds = await getOnlineUsers(user.companyId);

    return NextResponse.json({
      success: true,
      data: { onlineUserIds },
    });
  } catch (error) {
    console.error("Error fetching online users:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch online users" },
      { status: 500 }
    );
  }
}
