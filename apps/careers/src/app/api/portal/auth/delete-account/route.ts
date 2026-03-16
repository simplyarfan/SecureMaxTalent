import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";
import { notifyApplicationWithdrawn } from "@/lib/notifications";

// POST /api/portal/auth/delete-account - Delete candidate account
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { withdrawApplications = false } = body;

    // Get the account
    const account = await prisma.candidateAccount.findUnique({
      where: { id: session.accountId },
      include: {
        candidates: {
          include: {
            applications: {
              where: {
                status: {
                  notIn: ["WITHDRAWN", "REJECTED", "HIRED", "HIRED_ELSEWHERE"],
                },
              },
              select: {
                id: true,
                status: true,
                jobId: true,
                job: {
                  select: {
                    title: true,
                    companyId: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!account) {
      return NextResponse.json(
        { success: false, error: "Account not found" },
        { status: 404 }
      );
    }

    // Collect all active applications
    const activeApplications = account.candidates.flatMap((c) => c.applications);

    // If user wants to withdraw applications
    if (withdrawApplications && activeApplications.length > 0) {
      for (const app of activeApplications) {
        await prisma.application.update({
          where: { id: app.id },
          data: {
            status: "WITHDRAWN",
            withdrawnAtStage: app.status,
            withdrawnAt: new Date(),
            withdrawnReason: "Account deleted by user",
          },
        });

        // Create activity record
        await prisma.activity.create({
          data: {
            entityType: "application",
            entityId: app.id,
            action: "application_withdrawn",
            applicationId: app.id,
            metadata: {
              reason: "Account deleted by user",
              withdrawnAt: new Date().toISOString(),
            },
          },
        });

        // Create notification for webapp users
        await notifyApplicationWithdrawn({
          applicationId: app.id,
          candidateName: account.fullName,
          candidateEmail: account.email,
          jobId: app.jobId,
          jobTitle: app.job.title,
          reason: "Account deleted by user",
          reasonCategory: "Account deleted",
        });
      }
    }

    // Unlink candidates from account (keep their data for historical purposes)
    await prisma.candidate.updateMany({
      where: { accountId: account.id },
      data: { accountId: null },
    });

    // Delete the account
    await prisma.candidateAccount.delete({
      where: { id: account.id },
    });

    // Clear session cookie
    const cookieStore = await cookies();
    cookieStore.delete("portal_session");

    return NextResponse.json({
      success: true,
      message: "Account deleted successfully",
      data: {
        applicationsWithdrawn: withdrawApplications ? activeApplications.length : 0,
      },
    });
  } catch (error) {
    console.error("Error deleting account:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete account" },
      { status: 500 }
    );
  }
}
