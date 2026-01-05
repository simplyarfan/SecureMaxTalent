import { NextResponse } from "next/server";
import { getSession, createSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";

// PATCH /api/portal/auth/update-profile - Update current user's profile (name)
export async function PATCH(request: Request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { fullName } = body;

    if (!fullName || typeof fullName !== "string" || fullName.trim().length < 2) {
      return NextResponse.json(
        { success: false, error: "Full name must be at least 2 characters" },
        { status: 400 }
      );
    }

    // Update account name in database
    const updatedAccount = await prisma.candidateAccount.update({
      where: { id: session.accountId },
      data: { fullName: fullName.trim() },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        isEmailVerified: true,
        createdAt: true,
      },
    });

    // Refresh the session with the new name (updates JWT token)
    await createSession({
      id: updatedAccount.id,
      email: updatedAccount.email,
      fullName: updatedAccount.fullName,
    });

    return NextResponse.json({
      success: true,
      data: updatedAccount,
      message: "Profile updated successfully",
    });
  } catch (error) {
    console.error("Error updating profile:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
