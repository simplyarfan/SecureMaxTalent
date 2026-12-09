import { NextResponse } from "next/server";
import type { Prisma, TaskStatus } from "@prisma/client";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  isValidAssignee,
  MAX_TASK_DESCRIPTION,
  MAX_TASK_TITLE,
  parseDueDate,
  TASK_INCLUDE,
  TASK_STATUSES,
} from "@/lib/tasks";

type Params = { params: Promise<{ id: string }> };

/** Load a task the user is allowed to see: same company, and they created it, own it, or are an admin. */
async function loadTask(id: string, user: { id: string; companyId: string; role: string }) {
  const task = await prisma.task.findFirst({ where: { id, companyId: user.companyId } });
  if (!task) return null;
  const involved = task.createdById === user.id || task.assigneeId === user.id || user.role === "ADMIN";
  return involved ? task : null;
}

// GET /api/tasks/[id]
export async function GET(_request: Request, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const task = await loadTask(id, user);
  if (!task) return NextResponse.json({ success: false, error: "Task not found" }, { status: 404 });

  const full = await prisma.task.findUnique({ where: { id }, include: TASK_INCLUDE });
  return NextResponse.json({ success: true, data: full });
}

/**
 * PATCH /api/tasks/[id]
 * The creator (or an admin) can edit anything. The assignee can update the
 * status and flag, so they can tick it off.
 */
export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const existing = await loadTask(id, user);
    if (!existing) return NextResponse.json({ success: false, error: "Task not found" }, { status: 404 });

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return badRequest("Invalid request");

    const canEdit = existing.createdById === user.id || user.role === "ADMIN";
    const data: Prisma.TaskUncheckedUpdateInput = {};

    if (body.status !== undefined) {
      if (!TASK_STATUSES.includes(body.status as TaskStatus)) return badRequest("Invalid status");
      data.status = body.status;
      if (body.status === "COMPLETED" && existing.status !== "COMPLETED") data.completedAt = new Date();
      if (body.status !== "COMPLETED") data.completedAt = null;
    }
    if (body.flagged !== undefined) data.flagged = body.flagged === true;

    const editsDetails = ["title", "description", "dueDate", "assigneeId"].some((key) => body[key] !== undefined);
    if (editsDetails && !canEdit) {
      return NextResponse.json(
        { success: false, error: "Only the person who created this task can change it" },
        { status: 403 }
      );
    }

    if (body.title !== undefined) {
      const title = typeof body.title === "string" ? body.title.trim() : "";
      if (!title) return badRequest("Task title is required");
      if (title.length > MAX_TASK_TITLE) return badRequest(`Keep the title under ${MAX_TASK_TITLE} characters`);
      data.title = title;
    }
    if (body.description !== undefined) {
      const description = typeof body.description === "string" ? body.description.trim() : "";
      if (description.length > MAX_TASK_DESCRIPTION) return badRequest("The description is too long");
      data.description = description || null;
    }
    if (body.dueDate !== undefined) {
      const dueDate = parseDueDate(body.dueDate);
      if (dueDate === undefined) return badRequest("Invalid due date");
      data.dueDate = dueDate;
    }

    let newAssigneeId: string | null | undefined;
    if (body.assigneeId !== undefined) {
      newAssigneeId = typeof body.assigneeId === "string" && body.assigneeId ? body.assigneeId : null;
      if (newAssigneeId && !(await isValidAssignee(newAssigneeId, user.companyId))) {
        return badRequest("That teammate can't be assigned tasks");
      }
      data.assigneeId = newAssigneeId;
    }

    const task = await prisma.$transaction(async (tx) => {
      const updated = await tx.task.update({ where: { id }, data, include: TASK_INCLUDE });

      // Tell the creator when someone else finishes their task.
      if (data.status === "COMPLETED" && existing.status !== "COMPLETED" && existing.createdById !== user.id) {
        await tx.notification.create({
          data: {
            userId: existing.createdById,
            type: "TASK_COMPLETED",
            title: "Task completed",
            message: `${user.fullName} completed: "${updated.title}"`,
            actionUrl: "/dashboard/tasks?tab=assigned_by_me",
            metadata: { taskId: id, completedByName: user.fullName, completedById: user.id },
          },
        });
      }

      // Tell a newly assigned teammate.
      if (newAssigneeId && newAssigneeId !== existing.assigneeId && newAssigneeId !== user.id) {
        await tx.notification.create({
          data: {
            userId: newAssigneeId,
            type: "TASK_ASSIGNED",
            title: "Task assigned to you",
            message: `${user.fullName} assigned you: "${updated.title}"`,
            actionUrl: "/dashboard/tasks?tab=assigned_to_me",
            metadata: { taskId: id, assignedByName: user.fullName, assignedById: user.id },
          },
        });
      }
      return updated;
    });

    return NextResponse.json({ success: true, data: task });
  } catch (error) {
    console.error("Error updating task:", error);
    return NextResponse.json({ success: false, error: "Failed to update task" }, { status: 500 });
  }
}

/** DELETE /api/tasks/[id] - Only the creator or an admin can delete. */
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const task = await loadTask(id, user);
    if (!task) return NextResponse.json({ success: false, error: "Task not found" }, { status: 404 });
    if (task.createdById !== user.id && user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Only the person who created this task can delete it" },
        { status: 403 }
      );
    }

    await prisma.task.delete({ where: { id } });
    return NextResponse.json({ success: true, message: "Task deleted" });
  } catch (error) {
    console.error("Error deleting task:", error);
    return NextResponse.json({ success: false, error: "Failed to delete task" }, { status: 500 });
  }
}

function badRequest(error: string) {
  return NextResponse.json({ success: false, error }, { status: 400 });
}
