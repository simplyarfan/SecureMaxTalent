import type { Prisma, TaskStatus } from "@prisma/client";
import prisma from "@/lib/db";

export const TASK_STATUSES: TaskStatus[] = ["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"];

export const TASK_INCLUDE = {
  assignee: { select: { id: true, fullName: true, avatarUrl: true } },
  createdBy: { select: { id: true, fullName: true, avatarUrl: true } },
} satisfies Prisma.TaskInclude;

export const MAX_TASK_TITLE = 200;
export const MAX_TASK_DESCRIPTION = 4000;

/** An assignee must be an active teammate in the same company. */
export async function isValidAssignee(assigneeId: string, companyId: string): Promise<boolean> {
  const user = await prisma.user.findFirst({
    where: { id: assigneeId, companyId, isActive: true },
    select: { id: true },
  });
  return !!user;
}

/** Parse a due date from the client, or return undefined when it isn't a real date. */
export function parseDueDate(value: unknown): Date | null | undefined {
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}
