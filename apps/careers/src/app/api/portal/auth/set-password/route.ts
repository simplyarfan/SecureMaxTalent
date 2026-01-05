import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getSession, hashPassword, validatePassword } from "@/lib/portal-auth";

// POST /api/portal/auth/set-password - Set password for OAuth users
export async function POST(request: Request) {
  try {
    // Get current session
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { password } = body;

    // Validate password
    if (!password) {
      return NextResponse.json(
        { success: false, error: "Password is required" },
        { status: 400 }
      );
    }

    // Validate password strength
    const passwordValidation = validatePassword(password);
    if (!passwordValidation.valid) {
      return NextResponse.json(
        { success: false, error: passwordValidation.error },
        { status: 400 }
      );
    }

    // Get account
    const account = await prisma.candidateAccount.findUnique({
      where: { id: session.accountId },
    });

    if (!account) {
      return NextResponse.json(
        { success: false, error: "Account not found" },
        { status: 404 }
      );
    }

    // Check if password is already set
    if (account.passwordHash) {
      return NextResponse.json(
        { success: false, error: "Password is already set. Use change password instead." },
        { status: 400 }
      );
    }

    // Hash and save password
    const passwordHash = await hashPassword(password);

    await prisma.candidateAccount.update({
      where: { id: account.id },
      data: { passwordHash },
    });

    return NextResponse.json({
      success: true,
      message: "Password set successfully",
    });
  } catch (error) {
    console.error("Error setting password:", error);
    return NextResponse.json(
      { success: false, error: "Failed to set password" },
      { status: 500 }
    );
  }
}
