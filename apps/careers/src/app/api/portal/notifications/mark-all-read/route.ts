import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";

// POST /api/portal/notifications/mark-all-read - Mark all notifications as read
export async function POST() {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    // Mark all unread notifications as read
    const result = await prisma.candidateNotification.updateMany({
      where: {
        candidateAccountId: session.accountId,
        read: false,
      },
      data: { read: true },
    });

    return NextResponse.json({
      success: true,
      message: `Marked ${result.count} notifications as read`,
    });
  } catch (error) {
    console.error("Error marking notifications as read:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update notifications" },
      { status: 500 }
    );
  }
}
