import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// GET /api/jobs/approvals - Open job approval requests (all for approvers, own for recruiters)
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Approvers see every open request; recruiters see only their own submissions
    const isApprover = user.role === "ADMIN" || user.role === "HIRING_MANAGER";

    // Get open publish requests with job and user details
    const pendingApprovals = await prisma.jobPublishRequest.findMany({
      where: {
        job: { companyId: user.companyId },
        ...(isApprover ? {} : { requestedById: user.id }),
        status: {
          in: ["PENDING", "MORE_INFO_REQUESTED", "REVISION_SUBMITTED"],
        },
      },
      include: {
        job: {
          select: {
            id: true,
            title: true,
            department: true,
            location: true,
            employmentType: true,
            description: true,
            requirements: true,
            requiredSkills: true,
            preferredSkills: true,
            benefits: true,
            salaryMin: true,
            salaryMax: true,
            salaryCurrency: true,
            status: true,
            visibility: true,
            createdAt: true,
          },
        },
        requestedBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
            avatarUrl: true,
            role: true,
          },
        },
        comments: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                avatarUrl: true,
                role: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, data: pendingApprovals });
  } catch (error) {
    console.error("Error fetching pending approvals:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch pending approvals" },
      { status: 500 }
    );
  }
}
