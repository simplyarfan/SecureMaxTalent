import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getSession, generateToken } from "@/lib/portal-auth";
import { sendVerificationEmail } from "@/lib/smtp-email";

// POST /api/portal/auth/resend-verification - Resend verification email
export async function POST() {
  try {
    // Get current session
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    // Find account
    const account = await prisma.candidateAccount.findUnique({
      where: { id: session.accountId },
    });

    if (!account) {
      return NextResponse.json(
        { success: false, error: "Account not found" },
        { status: 404 }
      );
    }

    if (account.isEmailVerified) {
      return NextResponse.json({
        success: true,
        message: "Email is already verified",
      });
    }

    // Generate new verification token
    const verificationToken = generateToken();

    // Update account with new token
    await prisma.candidateAccount.update({
      where: { id: account.id },
      data: { verificationToken },
    });

    // Send verification email
    const sent = await sendVerificationEmail(
      account.email,
      account.fullName,
      verificationToken
    );

    if (!sent) {
      return NextResponse.json(
        { success: false, error: "Failed to send verification email" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Verification email sent successfully",
    });
  } catch (error) {
    console.error("Error resending verification email:", error);
    return NextResponse.json(
      { success: false, error: "Failed to resend verification email" },
      { status: 500 }
    );
  }
}
