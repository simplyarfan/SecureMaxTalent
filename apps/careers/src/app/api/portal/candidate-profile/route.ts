import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";

// GET /api/portal/candidate-profile - Get all candidate profiles for the logged-in user
export async function GET() {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const candidates = await prisma.candidate.findMany({
      where: { accountId: session.accountId },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            industry: true,
          },
        },
        attachments: {
          select: {
            id: true,
            fileName: true,
            fileType: true,
            fileSize: true,
            fileUrl: true,
            createdAt: true,
          },
        },
        applications: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            job: {
              select: {
                id: true,
                title: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        },
        _count: {
          select: {
            applications: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: candidates,
    });
  } catch (error) {
    console.error("Error fetching candidate profiles:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch candidate profiles" },
      { status: 500 }
    );
  }
}
