import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// GET /api/employees - Get all employees with filters
export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const onboardingStatus = searchParams.get("onboardingStatus");
    const department = searchParams.get("department");
    const search = searchParams.get("search");

    // Build where clause
    const where: Record<string, unknown> = { companyId: user.companyId };

    if (status === "onboarding") {
      where.onboardingStatus = { in: ["PENDING", "IN_PROGRESS"] };
    } else if (status) {
      where.status = status;
    }

    if (onboardingStatus) {
      where.onboardingStatus = onboardingStatus;
    }

    if (department) {
      where.department = department;
    }

    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { employeeId: { contains: search, mode: "insensitive" } },
      ];
    }

    const employees = await prisma.employee.findMany({
      where,
      include: {
        manager: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        candidate: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: employees,
    });
  } catch (error) {
    console.error("Error fetching employees:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch employees" },
      { status: 500 }
    );
  }
}
