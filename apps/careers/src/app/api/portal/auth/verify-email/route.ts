import { NextResponse } from "next/server";
import { hashToken } from "@apex-talent/auth";
import prisma from "@/lib/db";
import { carryOverGuestCv, carryOverGuestDetails } from "@/lib/guest-carry-over";
import { linkGuestApplications } from "@/lib/link-guest-applications";

// POST /api/portal/auth/verify-email - Verify email with token
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { token } = body;

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Verification token is required" },
        { status: 400 }
      );
    }

    // Find account with matching verification token
    const account = await prisma.candidateAccount.findFirst({
      where: { verificationToken: hashToken(token) },
    });

    if (!account) {
      return NextResponse.json(
        { success: false, error: "Invalid verification token" },
        { status: 400 }
      );
    }

    if (account.isEmailVerified) {
      return NextResponse.json({
        success: true,
        message: "Email is already verified",
      });
    }

    // Mark email as verified
    await prisma.candidateAccount.update({
      where: { id: account.id },
      data: {
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        verificationToken: null,
      },
    });

    // Now the inbox is proven theirs, applications made with it show in their portal
    await linkGuestApplications(account);
    // What they gave us when applying as a guest fills their new profile
    await carryOverGuestDetails(account.id);
    await carryOverGuestCv(account.id);

    return NextResponse.json({
      success: true,
      message: "Email verified successfully",
    });
  } catch (error) {
    console.error("Error verifying email:", error);
    return NextResponse.json(
      { success: false, error: "Failed to verify email" },
      { status: 500 }
    );
  }
}

// GET /api/portal/auth/verify-email - Verify email via link
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get("token");

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Verification token is required" },
        { status: 400 }
      );
    }

    // Find account with matching verification token
    const account = await prisma.candidateAccount.findFirst({
      where: { verificationToken: hashToken(token) },
    });

    if (!account) {
      return NextResponse.json(
        { success: false, error: "Invalid verification token" },
        { status: 400 }
      );
    }

    if (account.isEmailVerified) {
      return NextResponse.json({
        success: true,
        message: "Email is already verified",
      });
    }

    // Mark email as verified
    await prisma.candidateAccount.update({
      where: { id: account.id },
      data: {
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        verificationToken: null,
      },
    });

    // Now the inbox is proven theirs, applications made with it show in their portal
    await linkGuestApplications(account);
    // What they gave us when applying as a guest fills their new profile
    await carryOverGuestDetails(account.id);
    await carryOverGuestCv(account.id);

    return NextResponse.json({
      success: true,
      message: "Email verified successfully",
    });
  } catch (error) {
    console.error("Error verifying email:", error);
    return NextResponse.json(
      { success: false, error: "Failed to verify email" },
      { status: 500 }
    );
  }
}
