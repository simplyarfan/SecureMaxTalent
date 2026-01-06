import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { updatePresence } from "@/lib/redis";

// POST /api/presence/heartbeat - Update user presence
export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user || !user.companyId) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    await updatePresence(user.id, user.companyId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating presence:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update presence" },
      { status: 500 }
    );
  }
}
