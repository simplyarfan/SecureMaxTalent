import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { Prisma } from "@prisma/client";
import { cacheAside, cacheDelete, CACHE_TTL } from "@/lib/redis";

// GET /api/tasks - List all tasks
export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");
    const flaggedParam = searchParams.get("flagged");
    const type = searchParams.get("type"); // "my" | "assigned_to_me" | "assigned_by_me" | "all"

    // Cache key includes user + all filters
    const cacheKey = `tasks:${user.companyId}:${user.id}:${type || "default"}:${statusParam || ""}:${flaggedParam || ""}`;

    const tasks = await cacheAside(
      cacheKey,
      async () => {
        // Build the where clause based on type
        const where: Prisma.TaskWhereInput = {
          companyId: user.companyId,
        };

        // Add status filter if provided
        if (statusParam === "PENDING" || statusParam === "IN_PROGRESS" || statusParam === "COMPLETED" || statusParam === "CANCELLED") {
          where.status = statusParam;
        }

        // Add flagged filter if provided
        if (flaggedParam === "true") {
          where.flagged = true;
        }

        if (type === "my") {
          where.createdById = user.id;
          where.OR = [
            { assigneeId: null },
            { assigneeId: user.id },
          ];
        } else if (type === "assigned_to_me") {
          where.assigneeId = user.id;
          where.NOT = { createdById: user.id };
        } else if (type === "assigned_by_me") {
          where.createdById = user.id;
          where.assigneeId = { not: null };
          where.NOT = { assigneeId: user.id };
        } else {
          where.OR = [
            { createdById: user.id },
            { assigneeId: user.id },
          ];
        }

        return prisma.task.findMany({
          where,
          include: {
            assignee: {
              select: { id: true, fullName: true, avatarUrl: true },
            },
            createdBy: {
              select: { id: true, fullName: true, avatarUrl: true },
            },
          },
          orderBy: [
            { flagged: "desc" },
            { status: "asc" },
            { dueDate: "asc" },
            { createdAt: "desc" },
          ],
        });
      },
      CACHE_TTL.MEDIUM // 5 minutes
    );

    return NextResponse.json({ success: true, data: tasks });
  } catch (error) {
    console.error("Error fetching tasks:", error);
    if (error instanceof Error) {
      console.error("Error message:", error.message);
      console.error("Error stack:", error.stack);
    }
    return NextResponse.json(
      { success: false, error: "Failed to fetch tasks" },
      { status: 500 }
    );
  }
}

// POST /api/tasks - Create a new task
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();

    if (!body.title || !body.title.trim()) {
      return NextResponse.json(
        { success: false, error: "Task title is required" },
        { status: 400 }
      );
    }

    // Admins and hiring managers can assign tasks to others
    const canAssignTasks = user.role === "ADMIN" || user.role === "HIRING_MANAGER";
    const assigneeId = canAssignTasks && body.assigneeId ? body.assigneeId : null;

    const task = await prisma.task.create({
      data: {
        title: body.title.trim(),
        description: body.description?.trim() || null,
        dueDate: body.dueDate ? new Date(body.dueDate) : null,
        flagged: body.flagged || false,
        status: body.status || "PENDING",
        assigneeId,
        relatedType: body.relatedType || null,
        relatedId: body.relatedId || null,
        createdById: user.id,
        companyId: user.companyId,
      },
      include: {
        assignee: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
        createdBy: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
      },
    });

    // Create notification for assignee if different from creator
    if (assigneeId && assigneeId !== user.id) {
      await prisma.notification.create({
        data: {
          userId: body.assigneeId,
          type: "TASK_ASSIGNED",
          title: "New Task Assigned",
          message: `${user.fullName} assigned you a task: "${body.title}"`,
          actionUrl: "/dashboard/tasks",
          metadata: {
            taskId: task.id,
            assignedByName: user.fullName,
            assignedById: user.id,
          },
        },
      });
    }

    // Invalidate task caches for this company (fire and forget)
    cacheDelete(`tasks:${user.companyId}:*`).catch(() => {});

    return NextResponse.json({ success: true, data: task });
  } catch (error) {
    console.error("Error creating task:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create task" },
      { status: 500 }
    );
  }
}
