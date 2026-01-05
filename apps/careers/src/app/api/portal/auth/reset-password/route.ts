import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { hashPassword, validatePassword } from "@/lib/portal-auth";
import { sendPasswordResetConfirmationEmail } from "@/lib/smtp-email";

// POST /api/portal/auth/reset-password - Reset password with token
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { token, password } = body;

    // Validate inputs
    if (!token || !password) {
      return NextResponse.json(
        { success: false, error: "Token and new password are required" },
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

    // Find account with valid reset token
    const account = await prisma.candidateAccount.findFirst({
      where: {
        resetToken: token,
        resetTokenExpiry: {
          gt: new Date(),
        },
      },
    });

    if (!account) {
      return NextResponse.json(
        { success: false, error: "Invalid or expired reset token" },
        { status: 400 }
      );
    }

    // Hash new password
    const passwordHash = await hashPassword(password);

    // Update password and clear reset token
    await prisma.candidateAccount.update({
      where: { id: account.id },
      data: {
        passwordHash,
        resetToken: null,
        resetTokenExpiry: null,
      },
    });

    // Send confirmation email
    try {
      await sendPasswordResetConfirmationEmail(account.email, account.fullName);
    } catch (emailError) {
      console.error("Failed to send password reset confirmation email:", emailError);
      // Don't fail the request if email fails - password was still reset
    }

    return NextResponse.json({
      success: true,
      message: "Password has been reset successfully. You can now login.",
    });
  } catch (error) {
    console.error("Error resetting password:", error);
    return NextResponse.json(
      { success: false, error: "Failed to reset password" },
      { status: 500 }
    );
  }
}
