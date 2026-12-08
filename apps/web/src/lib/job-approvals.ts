import prisma from "@/lib/db";
import type { Prisma, UserRole } from "@prisma/client";

/** Roles that approve, reject and directly publish jobs. */
export const JOB_APPROVER_ROLES: UserRole[] = ["ADMIN", "HIRING_MANAGER"];

export function canApproveJobs(role: string): boolean {
  return (JOB_APPROVER_ROLES as string[]).includes(role);
}

type Db = Prisma.TransactionClient | typeof prisma;

/** Notify every approver in the company, except the person who acted. */
export async function notifyJobApprovers(
  db: Db,
  params: { companyId: string; excludeUserId: string; jobId: string; title: string; message: string }
): Promise<void> {
  const approvers = await db.user.findMany({
    where: {
      companyId: params.companyId,
      role: { in: JOB_APPROVER_ROLES },
      isActive: true,
      id: { not: params.excludeUserId },
    },
    select: { id: true },
  });
  if (approvers.length === 0) return;

  await db.notification.createMany({
    data: approvers.map((approver) => ({
      userId: approver.id,
      type: "SYSTEM" as const,
      title: params.title,
      message: params.message,
      actionUrl: `/dashboard/jobs/${params.jobId}`,
      metadata: { jobId: params.jobId },
    })),
  });
}
