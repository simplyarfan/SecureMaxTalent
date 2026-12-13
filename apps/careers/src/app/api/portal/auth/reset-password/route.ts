import { NextResponse } from "next/server";
import { hashToken } from "@apex-talent/auth";
import prisma from "@/lib/db";
import { hashPassword, sessionCutoff, validatePassword } from "@/lib/portal-auth";
import { sendPasswordResetConfirmationEmail } from "@/lib/smtp-email";
import { checkSharedRateLimit, createRateLimitKey, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";

// POST /api/portal/auth/reset-password - Reset password with token
export async function POST(request: Request) {
  try {
    const limit = await checkSharedRateLimit(createRateLimitKey(request, "portal-reset-password"), RATE_LIMIT_PRESETS.auth);
    if (!limit.success) {
      const retryAfter = Math.ceil((limit.resetTime - Date.now()) / 1000);
      return NextResponse.json(
        { success: false, error: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(retryAfter) } }
      );
    }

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
        resetToken: hashToken(token),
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
        // Whoever had the old password may still be signed in somewhere
        sessionsValidFrom: sessionCutoff(),
      },
    });

    // Send confirmation email - MUST succeed
    await sendPasswordResetConfirmationEmail(account.email, account.fullName);

    return NextResponse.json({
      success: true,
      message: "Password has been reset successfully. You can now login.",
    });
  } catch (error) {
    console.error("Error resetting password:", error);
    return NextResponse.json(
      { success: false, error: "Failed to reset password. Please try again." },
      { status: 500 }
    );
  }
}
