import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getPusherServer } from "@/lib/pusher-server";

// POST /api/pusher/auth - Authenticate users for Pusher presence channels
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.text();
    const params = new URLSearchParams(body);
    const socketId = params.get("socket_id");
    const channelName = params.get("channel_name");

    if (!socketId || !channelName) {
      return NextResponse.json(
        { success: false, error: "Missing socket_id or channel_name" },
        { status: 400 }
      );
    }

    // Only allow users to join their own company's presence channel
    const expectedChannel = `presence-company-${user.companyId}`;
    if (channelName !== expectedChannel) {
      return NextResponse.json(
        { success: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    const pusher = getPusherServer();
    const authResponse = pusher.authorizeChannel(socketId, channelName, {
      user_id: user.id,
      user_info: {
        name: user.fullName,
        email: user.email,
        role: user.role,
      },
    });

    return NextResponse.json(authResponse);
  } catch (error) {
    console.error("Pusher auth error:", error);
    return NextResponse.json(
      { success: false, error: "Auth failed" },
      { status: 500 }
    );
  }
}
