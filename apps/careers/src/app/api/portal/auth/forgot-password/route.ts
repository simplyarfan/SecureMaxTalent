import { NextResponse } from "next/server";
import { hashToken } from "@apex-talent/auth";
import prisma from "@/lib/db";
import { generateToken, validateEmail } from "@/lib/portal-auth";
import { sendPasswordResetEmail } from "@/lib/smtp-email";
import { checkSharedRateLimit, createRateLimitKey, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";

// POST /api/portal/auth/forgot-password - Request password reset
export async function POST(request: Request) {
  try {
    // Each request sends an email, so cap it to stop inbox flooding
    const limit = await checkSharedRateLimit(createRateLimitKey(request, "portal-forgot-password"), RATE_LIMIT_PRESETS.passwordReset);
    if (!limit.success) {
      const retryAfter = Math.ceil((limit.resetTime - Date.now()) / 1000);
      return NextResponse.json(
        { success: false, error: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(retryAfter) } }
      );
    }

    const body = await request.json();
    const { email } = body;

    // Validate email
    if (!email || !validateEmail(email)) {
      return NextResponse.json(
        { success: false, error: "Valid email is required" },
        { status: 400 }
      );
    }

    // Find account
    const account = await prisma.candidateAccount.findUnique({
      where: { email: email.toLowerCase() },
    });

    // Always return success to prevent email enumeration
    if (!account) {
      return NextResponse.json({
        success: true,
        message: "If an account exists with this email, a password reset link will be sent.",
      });
    }

    // Generate reset token with 1 hour expiry
    const resetToken = generateToken();
    const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    // Update account with reset token
    await prisma.candidateAccount.update({
      where: { id: account.id },
      data: {
        // Only a hash is stored; the link in the email carries the token itself
        resetToken: hashToken(resetToken),
        resetTokenExpiry,
      },
    });

    // Send password reset email - MUST succeed or operation fails
    await sendPasswordResetEmail(account.email, account.fullName, resetToken);

    return NextResponse.json({
      success: true,
      message: "Password reset link has been sent to your email.",
    });
  } catch (error) {
    console.error("Error requesting password reset:", error);
    return NextResponse.json(
      { success: false, error: "Failed to send password reset email. Please try again." },
      { status: 500 }
    );
  }
}
