import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cacheDelete } from "@/lib/redis";

// GET /api/tasks/[id] - Get a single task
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const task = await prisma.task.findUnique({
      where: { id },
      include: {
        assignee: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
        createdBy: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
      },
    });

    if (!task) {
      return NextResponse.json(
        { success: false, error: "Task not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: task });
  } catch (error) {
    console.error("Error fetching task:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch task" },
      { status: 500 }
    );
  }
}

// PATCH /api/tasks/[id] - Update a task
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;
    const body = await request.json();

    const existingTask = await prisma.task.findUnique({
      where: { id },
      include: {
        createdBy: { select: { id: true, fullName: true } },
      },
    });
    if (!existingTask) {
      return NextResponse.json(
        { success: false, error: "Task not found" },
        { status: 404 }
      );
    }

    const updateData: Record<string, unknown> = {};

    if (body.title !== undefined) {
      updateData.title = body.title.trim();
    }
    if (body.description !== undefined) {
      updateData.description = body.description?.trim() || null;
    }
    if (body.dueDate !== undefined) {
      updateData.dueDate = body.dueDate ? new Date(body.dueDate) : null;
    }
    if (body.flagged !== undefined) {
      updateData.flagged = body.flagged;
    }
    if (body.status !== undefined) {
      updateData.status = body.status;

      // Track completion time
      if (body.status === "COMPLETED" && existingTask.status !== "COMPLETED") {
        updateData.completedAt = new Date();

        // Notify the task creator if completed by assignee (different person)
        if (existingTask.createdById !== user.id && existingTask.assigneeId === user.id) {
          await prisma.notification.create({
            data: {
              userId: existingTask.createdById,
              type: "TASK_COMPLETED",
              title: "Task Completed",
              message: `${user.fullName} completed the task: "${existingTask.title}"`,
              actionUrl: "/dashboard/tasks",
              metadata: {
                taskId: id,
                completedByName: user.fullName,
                completedById: user.id,
              },
            },
          });
        }
      } else if (body.status !== "COMPLETED") {
        updateData.completedAt = null;
      }
    }
    if (body.assigneeId !== undefined) {
      updateData.assigneeId = body.assigneeId || null;

      // Notify new assignee if different from existing
      if (body.assigneeId && body.assigneeId !== existingTask.assigneeId && body.assigneeId !== user.id) {
        await prisma.notification.create({
          data: {
            userId: body.assigneeId,
            type: "TASK_ASSIGNED",
            title: "Task Assigned to You",
            message: `${user.fullName} assigned you a task: "${existingTask.title}"`,
            actionUrl: "/dashboard/tasks",
            metadata: {
              taskId: id,
              assignedByName: user.fullName,
              assignedById: user.id,
            },
          },
        });
      }
    }

    const task = await prisma.task.update({
      where: { id },
      data: updateData,
      include: {
        assignee: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
        createdBy: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
      },
    });

    // Invalidate task caches (fire and forget)
    cacheDelete(`tasks:${user.companyId}:*`).catch(() => {});

    return NextResponse.json({ success: true, data: task });
  } catch (error) {
    console.error("Error updating task:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update task" },
      { status: 500 }
    );
  }
}

// DELETE /api/tasks/[id] - Delete a task
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const task = await prisma.task.findUnique({ where: { id } });
    if (!task) {
      return NextResponse.json(
        { success: false, error: "Task not found" },
        { status: 404 }
      );
    }

    await prisma.task.delete({ where: { id } });

    // Invalidate task caches (fire and forget)
    cacheDelete(`tasks:${task.companyId}:*`).catch(() => {});

    return NextResponse.json({ success: true, message: "Task deleted" });
  } catch (error) {
    console.error("Error deleting task:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete task" },
      { status: 500 }
    );
  }
}
