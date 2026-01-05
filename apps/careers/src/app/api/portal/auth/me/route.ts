import { NextResponse } from "next/server";
import { getSession, getCurrentAccount } from "@/lib/portal-auth";
import prisma from "@/lib/db";

// GET /api/portal/auth/me - Get current authenticated user
export async function GET() {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const account = await getCurrentAccount();

    if (!account) {
      return NextResponse.json(
        { success: false, error: "Account not found" },
        { status: 404 }
      );
    }

    // Get candidate profiles associated with this account
    const candidates = await prisma.candidate.findMany({
      where: { accountId: account.id },
      select: {
        id: true,
        companyId: true,
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
          },
        },
      },
    });

    // Get applications for all linked candidates
    const applications = await prisma.application.findMany({
      where: {
        candidateId: { in: candidates.map((c) => c.id) },
      },
      select: {
        id: true,
        status: true,
        createdAt: true,
        job: {
          select: {
            id: true,
            title: true,
            location: true,
            employmentType: true,
            company: {
              select: {
                id: true,
                name: true,
                logoUrl: true,
              },
            },
          },
        },
        interviews: {
          where: {
            status: "SCHEDULED",
          },
          select: {
            id: true,
            scheduledAt: true,
            durationMinutes: true,
            type: true,
            status: true,
            meetingUrl: true,
            location: true,
          },
          orderBy: { scheduledAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // Map createdAt to appliedAt for frontend consistency
    const applicationsWithAppliedAt = applications.map((app) => ({
      ...app,
      appliedAt: app.createdAt,
    }));

    return NextResponse.json({
      success: true,
      data: {
        ...account,
        candidates,
        applications: applicationsWithAppliedAt,
      },
    });
  } catch (error) {
    console.error("Error getting current user:", error);
    return NextResponse.json(
      { success: false, error: "Failed to get user data" },
      { status: 500 }
    );
  }
}
