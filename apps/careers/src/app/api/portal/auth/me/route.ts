import { NextResponse } from "next/server";
import { getSession, getCurrentAccount } from "@/lib/portal-auth";
import prisma from "@/lib/db";
import { linkGuestApplications } from "@/lib/link-guest-applications";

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

    // Applications made as a guest before signing up become theirs once the email is verified.
    // Done here too, so people already signed in see them without signing in again.
    if (account.isEmailVerified) await linkGuestApplications(account);

    // Get candidate profiles with applications in a single query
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
        applications: {
          select: {
            id: true,
            status: true,
            withdrawnAtStage: true,
            createdAt: true,
            // Only offers the team has sent; drafts stay private
            offer: {
              select: {
                status: true,
                salary: true,
                currency: true,
                startDate: true,
                acceptanceDeadline: true,
                workLocation: true,
                workingHours: true,
                benefitsSummary: true,
                additionalNotes: true,
                sentAt: true,
              },
            },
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
              // Upcoming and finished ones: the portal lists both under Interviews
              where: {
                status: { in: ["SCHEDULED", "COMPLETED"] },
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
        },
      },
    });

    // Flatten applications from all candidates and map createdAt to appliedAt
    const applicationsWithAppliedAt = candidates
      .flatMap((c) => c.applications)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((app) => ({
        ...app,
        offer: app.offer && app.offer.status !== "DRAFT" ? { ...app.offer, salary: app.offer.salary?.toString() ?? null } : null,
        appliedAt: app.createdAt,
      }));

    // Strip applications from candidates for the response (they're returned separately)
    const candidatesWithoutApps = candidates.map(({ applications: _apps, ...rest }) => rest);

    return NextResponse.json({
      success: true,
      data: {
        ...account,
        candidates: candidatesWithoutApps,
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
