import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { disconnectMicrosoftAccount } from "@/lib/microsoft-graph";

// POST /api/auth/microsoft/disconnect - Disconnect Microsoft account
export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    await disconnectMicrosoftAccount(user.id);

    return NextResponse.json({
      success: true,
      message: "Microsoft account disconnected successfully",
    });
  } catch (error) {
    console.error("Disconnect Microsoft error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to disconnect Microsoft account" },
      { status: 500 }
    );
  }
}
