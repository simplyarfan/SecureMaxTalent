import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// GET /api/jobs/approvals - Get all pending job approvals
export async function GET() {
  try {
    // Get all pending publish requests with job and user details
    const pendingApprovals = await prisma.jobPublishRequest.findMany({
      where: {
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
