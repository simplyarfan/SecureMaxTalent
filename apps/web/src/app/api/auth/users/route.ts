import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// GET /api/auth/users - Get all users for demo user switcher
export async function GET() {
  try {
    // Get the first company
    const company = await prisma.company.findFirst();
    if (!company) {
      return NextResponse.json(
        { success: false, error: "No company found" },
        { status: 404 }
      );
    }

    // Get all users for the company
    const users = await prisma.user.findMany({
      where: { companyId: company.id },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        avatarUrl: true,
      },
      orderBy: [
        { role: "asc" }, // HIRING_MANAGER first, then RECRUITER
        { fullName: "asc" },
      ],
    });

    return NextResponse.json({ success: true, data: users });
  } catch (error) {
    console.error("Error fetching users:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch users" },
      { status: 500 }
    );
  }
}
