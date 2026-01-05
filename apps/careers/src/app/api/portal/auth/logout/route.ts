import { NextResponse } from "next/server";
import { destroySession } from "@/lib/portal-auth";

// POST /api/portal/auth/logout - Logout from candidate portal
export async function POST() {
  try {
    await destroySession();

    return NextResponse.json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    console.error("Error logging out:", error);
    return NextResponse.json(
      { success: false, error: "Failed to logout" },
      { status: 500 }
    );
  }
}
