import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cacheDelete } from "@/lib/redis";

// PATCH /api/admin/team/[id]/role - Update a team member's role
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
    const { role } = body;

    // Validate role
    const validRoles = ["ADMIN", "RECRUITER", "HIRING_MANAGER"];
    if (!role || !validRoles.includes(role)) {
      return NextResponse.json({ success: false, error: "Invalid role" }, { status: 400 });
    }

    // Find the user to update
    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true, companyId: true, role: true },
    });

    if (!targetUser) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    // Verify company ownership
    if (targetUser.companyId !== user.companyId) {
      return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
    }

    // Prevent self-demotion from ADMIN
    if (id === user.id && targetUser.role === "ADMIN" && role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Cannot demote yourself from ADMIN role" },
        { status: 403 }
      );
    }

    // Update role in transaction
    const updated = await prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id },
        data: { role },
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
          action: "USER_ROLE_UPDATED",
          userId: user.id,
          metadata: {
            previousRole: targetUser.role,
            newRole: role,
          },
        },
      });

      return updatedUser;
    });

    // The Performance tab caches people with their role; show the new one straight away
    await cacheDelete(`metrics:recruiters:${user.companyId}:all:now:all`);

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Error updating role:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update role" },
      { status: 500 }
    );
  }
}
