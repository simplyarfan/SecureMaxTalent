import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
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
import type { TaskStatus } from "@prisma/client";

/**
 * GET /api/tasks?type=my|assigned_to_me|assigned_by_me&status=&flagged=
 *
 * Read straight from the database: tasks change hand-to-hand between
 * teammates, and a cached list would hide a newly assigned task.
 */
export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") as TaskStatus | null;
    const type = searchParams.get("type");

    const where: Prisma.TaskWhereInput = { companyId: user.companyId };
    if (status && TASK_STATUSES.includes(status)) where.status = status;
    if (searchParams.get("flagged") === "true") where.flagged = true;

    if (type === "my") {
      // Things I'm doing myself: my own unassigned tasks and anything on my plate.
      where.OR = [{ createdById: user.id, assigneeId: null }, { assigneeId: user.id }];
    } else if (type === "assigned_to_me") {
      where.assigneeId = user.id;
      where.createdById = { not: user.id };
    } else if (type === "assigned_by_me") {
      where.createdById = user.id;
      where.AND = [{ assigneeId: { not: null } }, { assigneeId: { not: user.id } }];
    } else {
      where.OR = [{ createdById: user.id }, { assigneeId: user.id }];
    }

    const tasks = await prisma.task.findMany({
      where,
      include: TASK_INCLUDE,
      orderBy: [{ flagged: "desc" }, { status: "asc" }, { dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
      take: 500,
    });

    return NextResponse.json({ success: true, data: tasks });
  } catch (error) {
    console.error("Error fetching tasks:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch tasks" }, { status: 500 });
  }
}

/** POST /api/tasks - Create a task, optionally assigned to a teammate. */
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (!title) return badRequest("Task title is required");
    if (title.length > MAX_TASK_TITLE) return badRequest(`Keep the title under ${MAX_TASK_TITLE} characters`);

    const description = typeof body.description === "string" ? body.description.trim() || null : null;
    if (description && description.length > MAX_TASK_DESCRIPTION) return badRequest("The description is too long");

    const dueDate = parseDueDate(body.dueDate ?? null);
    if (dueDate === undefined) return badRequest("Invalid due date");

    // Anyone on the team can hand a task to a teammate in the same company.
    const assigneeId = typeof body.assigneeId === "string" && body.assigneeId ? body.assigneeId : null;
    if (assigneeId && !(await isValidAssignee(assigneeId, user.companyId))) {
      return badRequest("That teammate can't be assigned tasks");
    }

    const task = await prisma.$transaction(async (tx) => {
      const created = await tx.task.create({
        data: {
          title,
          description,
          dueDate,
          flagged: body.flagged === true,
          status: "PENDING",
          assigneeId,
          relatedType: typeof body.relatedType === "string" ? body.relatedType : null,
          relatedId: typeof body.relatedId === "string" ? body.relatedId : null,
          createdById: user.id,
          companyId: user.companyId,
        },
        include: TASK_INCLUDE,
      });

      if (assigneeId && assigneeId !== user.id) {
        await tx.notification.create({
          data: {
            userId: assigneeId,
            type: "TASK_ASSIGNED",
            title: "New task assigned",
            message: `${user.fullName} assigned you: "${title}"`,
            actionUrl: "/dashboard/tasks?tab=assigned_to_me",
            metadata: { taskId: created.id, assignedByName: user.fullName, assignedById: user.id },
          },
        });
      }
      return created;
    });

    return NextResponse.json({ success: true, data: task });
  } catch (error) {
    console.error("Error creating task:", error);
    return NextResponse.json({ success: false, error: "Failed to create task" }, { status: 500 });
  }
}

function badRequest(error: string) {
  return NextResponse.json({ success: false, error }, { status: 400 });
}
