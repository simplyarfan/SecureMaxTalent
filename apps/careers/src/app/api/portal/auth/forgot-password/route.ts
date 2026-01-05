import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { generateToken, validateEmail } from "@/lib/portal-auth";
import { sendPasswordResetEmail } from "@/lib/smtp-email";

// POST /api/portal/auth/forgot-password - Request password reset
export async function POST(request: Request) {
  try {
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
        resetToken,
        resetTokenExpiry,
      },
    });

    // Send password reset email
    try {
      await sendPasswordResetEmail(account.email, account.fullName, resetToken);
    } catch (emailError) {
      console.error("Failed to send password reset email:", emailError);
      // Still return success to prevent email enumeration
    }

    return NextResponse.json({
      success: true,
      message: "If an account exists with this email, a password reset link will be sent.",
    });
  } catch (error) {
    console.error("Error requesting password reset:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process request" },
      { status: 500 }
    );
  }
}
