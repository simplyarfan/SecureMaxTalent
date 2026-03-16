import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import bcrypt from "bcryptjs";

// POST /api/seed - Seed the database with the admin user
// WARNING: This endpoint is destructive and should only be used in development
export async function POST() {
  if (process.env.ENABLE_SEED_API !== "true") {
    return NextResponse.json(
      { success: false, error: "Seed endpoint is disabled" },
      { status: 403 }
    );
  }

  // Block in production environment
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { success: false, error: "Seed endpoint is disabled in production" },
      { status: 403 }
    );
  }

  try {
    // Check if already seeded
    const existingUsers = await prisma.user.count();
    if (existingUsers > 0) {
      return NextResponse.json({
        success: false,
        error: "Database already has users. Skipping seed.",
      });
    }

    // Create company
    const company = await prisma.company.create({
      data: {
        name: "SecureMax",
        slug: "securemax",
        website: "https://securemaxtech.com",
        industry: "Technology",
        size: "100-500",
        location: "San Francisco, CA",
      },
    });

    // Create admin user with properly hashed password
    const passwordHash = await bcrypt.hash("Admin123$", 12);

    const admin = await prisma.user.create({
      data: {
        email: "syedarfan@securemaxtech.com",
        passwordHash,
        fullName: "Syed Arfan",
        role: "ADMIN",
        companyId: company.id,
        emailVerified: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Database seeded successfully",
      data: {
        company: company.name,
        admin: admin.email,
      },
    });
  } catch (error) {
    console.error("Error seeding database:", error);
    return NextResponse.json(
      { success: false, error: "Failed to seed database", details: String(error) },
      { status: 500 }
    );
  }
}

// GET /api/seed - Check seed status
export async function GET() {
  try {
    const [companiesCount, usersCount] = await Promise.all([
      prisma.company.count(),
      prisma.user.count(),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        companies: companiesCount,
        users: usersCount,
        seeded: usersCount > 0,
      },
    });
  } catch (error) {
    console.error("Error checking seed status:", error);
    return NextResponse.json(
      { success: false, error: "Failed to check seed status" },
      { status: 500 }
    );
  }
}
