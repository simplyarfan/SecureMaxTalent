import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// DELETE /api/admin/team/[id] - Remove a team member
export async function DELETE(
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

    // Prevent self-deletion
    if (id === user.id) {
      return NextResponse.json(
        { success: false, error: "Cannot remove your own account" },
        { status: 403 }
      );
    }

    // Find the user to delete
    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true, companyId: true, email: true },
    });

    if (!targetUser) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    // Verify company ownership
    if (targetUser.companyId !== user.companyId) {
      return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
    }

    // Delete user in transaction
    await prisma.$transaction(async (tx) => {
      // Log activity before deletion
      await tx.activity.create({
        data: {
          entityType: "user",
          entityId: id,
          action: "USER_REMOVED",
          userId: user.id,
          metadata: {
            removedUserEmail: targetUser.email,
          },
        },
      });

      // Delete user (cascade will handle related records)
      await tx.user.delete({
        where: { id },
      });
    });

    return NextResponse.json({ success: true, message: "Team member removed successfully" });
  } catch (error) {
    console.error("Error removing team member:", error);
    return NextResponse.json(
      { success: false, error: "Failed to remove team member" },
      { status: 500 }
    );
  }
}
