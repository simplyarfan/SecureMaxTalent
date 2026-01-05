import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// GET /api/tasks - List all tasks
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const assigneeId = searchParams.get("assigneeId");
    const priority = searchParams.get("priority");

    // Get the first company (for demo purposes)
    const company = await prisma.company.findFirst();
    if (!company) {
      return NextResponse.json(
        { success: false, error: "No company found" },
        { status: 400 }
      );
    }

    const where: Record<string, unknown> = {
      companyId: company.id,
    };

    if (status) {
      where.status = status;
    }
    if (assigneeId) {
      where.assigneeId = assigneeId;
    }
    if (priority) {
      where.priority = priority;
    }

    const tasks = await prisma.task.findMany({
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
        { status: "asc" },
        { dueDate: "asc" },
        { createdAt: "desc" },
      ],
    });

    return NextResponse.json({ success: true, data: tasks });
  } catch (error) {
    console.error("Error fetching tasks:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch tasks" },
      { status: 500 }
    );
  }
}

// POST /api/tasks - Create a new task
export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (!body.title || !body.title.trim()) {
      return NextResponse.json(
        { success: false, error: "Task title is required" },
        { status: 400 }
      );
    }

    // Get the first user and company (for demo purposes)
    const user = await prisma.user.findFirst({
      include: { company: true },
    });
    if (!user) {
      return NextResponse.json(
        { success: false, error: "No user found" },
        { status: 400 }
      );
    }

    const task = await prisma.task.create({
      data: {
        title: body.title.trim(),
        description: body.description?.trim() || null,
        dueDate: body.dueDate ? new Date(body.dueDate) : null,
        priority: body.priority || "MEDIUM",
        status: body.status || "PENDING",
        assigneeId: body.assigneeId || null,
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
    if (body.assigneeId && body.assigneeId !== user.id) {
      await prisma.notification.create({
        data: {
          userId: body.assigneeId,
          type: "TASK_ASSIGNED",
          title: "New Task Assigned",
          message: `You have been assigned a new task: ${body.title}`,
          actionUrl: `/dashboard?task=${task.id}`,
        },
      });
    }

    return NextResponse.json({ success: true, data: task });
  } catch (error) {
    console.error("Error creating task:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create task" },
      { status: 500 }
    );
  }
}
