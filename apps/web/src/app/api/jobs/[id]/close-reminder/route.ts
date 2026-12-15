import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { JOB_APPROVER_ROLES } from "@/lib/job-approval-roles";
import { createNotificationsForUsers } from "@/lib/notifications";

type RouteParams = { params: Promise<{ id: string }> };

/**
 * POST /api/jobs/[id]/close-reminder - Ask the company's hiring managers and
 * admins whether to close a job, after a recruiter makes a hire on it.
 * Closing a job is their call, so recruiters send this instead.
 */
export async function POST(_req: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const job = await prisma.job.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        status: true,
        companyId: true,
        applications: { where: { status: "HIRED" }, select: { candidate: { select: { fullName: true } } } },
      },
    });
    if (!job || job.companyId !== user.companyId) {
      return NextResponse.json({ success: false, error: "Job not found" }, { status: 404 });
    }
    if (job.status !== "ACTIVE") {
      return NextResponse.json({ success: false, error: "This job is already closed" }, { status: 400 });
    }

    const approvers = await prisma.user.findMany({
      where: { companyId: job.companyId, role: { in: [...JOB_APPROVER_ROLES] }, isActive: true, id: { not: user.id } },
      select: { id: true },
    });
    if (approvers.length === 0) {
      return NextResponse.json({ success: false, error: "There's no hiring manager or admin to remind" }, { status: 400 });
    }

    const hired = job.applications.flatMap((a) => (a.candidate ? [a.candidate.fullName] : []));
    const hiredText = hired.length > 0 ? `${hired.join(", ")} ${hired.length === 1 ? "was" : "were"} hired` : "Someone was hired";
    await createNotificationsForUsers(
      approvers.map((a) => a.id),
      {
        type: "SYSTEM",
        title: `Close ${job.title}?`,
        message: `${hiredText}. ${user.fullName ?? "A recruiter"} asks whether to close the job so it stops taking applications.`,
        actionUrl: `/dashboard/jobs/${job.id}`,
        metadata: { jobId: job.id, kind: "close-job-reminder", requestedById: user.id },
      }
    );

    return NextResponse.json({ success: true, data: { notified: approvers.length } });
  } catch (error) {
    console.error("Error sending close-job reminder:", error);
    return NextResponse.json({ success: false, error: "Couldn't send the reminder" }, { status: 500 });
  }
}
