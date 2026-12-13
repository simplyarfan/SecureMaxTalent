import prisma from "@/lib/db";
import { JOB_APPROVER_ROLES, canApproveJobs } from "@/lib/job-approval-roles";
import { sendJobApprovalRequestEmail } from "@/lib/smtp-email";
import type { Prisma, UserRole } from "@prisma/client";

export { JOB_APPROVER_ROLES, canApproveJobs };

type Db = Prisma.TransactionClient | typeof prisma;

/** Notify every approver in the company, except the person who acted, in the app and by email. */
export async function notifyJobApprovers(
  db: Db,
  params: { companyId: string; excludeUserId: string; jobId: string; jobTitle: string; title: string; message: string }
): Promise<void> {
  const approvers = await db.user.findMany({
    where: {
      companyId: params.companyId,
      role: { in: [...JOB_APPROVER_ROLES] as UserRole[] },
      isActive: true,
      id: { not: params.excludeUserId },
    },
    select: { id: true, email: true, fullName: true },
  });
  if (approvers.length === 0) return;

  // Email too, so approvals don't wait until someone opens the app. Not awaited:
  // this runs inside a transaction, and a failed email must not undo the request.
  for (const approver of approvers) {
    sendJobApprovalRequestEmail({
      to: approver.email,
      approverName: approver.fullName.split(" ")[0] || approver.fullName,
      jobTitle: params.jobTitle,
      jobId: params.jobId,
      heading: params.title,
      message: params.message,
    }).catch((err) => console.error("Approval email failed:", err));
  }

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
