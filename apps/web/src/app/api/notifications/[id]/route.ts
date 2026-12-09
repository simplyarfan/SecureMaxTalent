import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cacheDelete } from "@/lib/redis";

type Params = { params: Promise<{ id: string }> };

const notFound = () =>
  NextResponse.json({ success: false, error: "Notification not found" }, { status: 404 });

/** Clear every cached notification list for this user (bell menu and page use different sizes). */
function clearNotificationCache(userId: string) {
  cacheDelete(`notifications:${userId}:*`).catch(() => {});
}

// PATCH /api/notifications/[id] - Mark a notification as read (or unread)
export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { read?: unknown };
    if (body.read !== undefined && typeof body.read !== "boolean") {
      return NextResponse.json({ success: false, error: "read must be true or false" }, { status: 400 });
    }
    const read = body.read ?? true;

    // Only the owner can change it; anyone else gets the same answer as a missing one
    const result = await prisma.notification.updateMany({
      where: { id, userId: user.id },
      data: { read },
    });
    if (result.count === 0) return notFound();

    clearNotificationCache(user.id);
    return NextResponse.json({ success: true, data: { id, read } });
  } catch (error) {
    console.error("Error updating notification:", error);
    return NextResponse.json({ success: false, error: "Failed to update notification" }, { status: 500 });
  }
}

// DELETE /api/notifications/[id] - Delete a notification
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const result = await prisma.notification.deleteMany({ where: { id, userId: user.id } });
    if (result.count === 0) return notFound();

    clearNotificationCache(user.id);
    return NextResponse.json({ success: true, message: "Notification deleted" });
  } catch (error) {
    console.error("Error deleting notification:", error);
    return NextResponse.json({ success: false, error: "Failed to delete notification" }, { status: 500 });
  }
}
