import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// PATCH /api/admin/team/[id]/status - Update a team member's active status
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json({ success: false, error: "Admin access required" }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const { isActive } = body;

    if (typeof isActive !== "boolean") {
      return NextResponse.json({ success: false, error: "isActive must be a boolean" }, { status: 400 });
    }

    // Prevent self-deactivation
    if (id === user.id && !isActive) {
      return NextResponse.json(
        { success: false, error: "Cannot deactivate your own account" },
        { status: 403 }
      );
    }

    // Find the user to update
    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true, companyId: true, isActive: true },
    });

    if (!targetUser) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    // Verify company ownership
    if (targetUser.companyId !== user.companyId) {
      return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
    }

    // Update status in transaction
    const updated = await prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id },
        data: { isActive },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
        },
      });

      await tx.activity.create({
        data: {
          entityType: "user",
          entityId: id,
          action: isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
          userId: user.id,
        },
      });

      return updatedUser;
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Error updating status:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update status" },
      { status: 500 }
    );
  }
}
