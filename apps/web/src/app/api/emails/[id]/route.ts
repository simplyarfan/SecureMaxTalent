import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// GET /api/emails/[id] - Get a specific email log
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    const email = await prisma.emailLog.findUnique({
      where: { id },
      include: {
        sentBy: {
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
            email: true,
          },
        },
        application: {
          include: {
            job: {
              select: {
                id: true,
                title: true,
                department: true,
              },
            },
          },
        },
      },
    });

    if (!email) {
      return NextResponse.json(
        { success: false, error: "Email log not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: email });
  } catch (error) {
    console.error("Get email error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch email log" },
      { status: 500 }
    );
  }
}
