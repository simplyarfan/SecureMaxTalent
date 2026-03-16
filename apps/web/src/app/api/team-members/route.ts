import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cacheAside, CACHE_TTL } from "@/lib/redis";

// GET /api/team-members - List team members for task assignment
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const teamMembers = await cacheAside(
      `team-members:${user.companyId}`,
      async () => {
        return prisma.user.findMany({
          where: {
            companyId: user.companyId,
            isActive: true,
            role: { in: ["ADMIN", "RECRUITER", "HIRING_MANAGER"] },
          },
          orderBy: { fullName: "asc" },
          select: {
            id: true,
            fullName: true,
            role: true,
            avatarUrl: true,
          },
        });
      },
      CACHE_TTL.MEDIUM // 5 minutes
    );

    return NextResponse.json({ success: true, data: teamMembers });
  } catch (error) {
    console.error("Error fetching team members:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch team members" },
      { status: 500 }
    );
  }
}
