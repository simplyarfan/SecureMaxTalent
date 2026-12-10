import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import {
  hashPassword,
  validatePassword,
  validateEmail,
  generateToken,
  createSession,
} from "@/lib/portal-auth";
import { sendVerificationEmail } from "@/lib/smtp-email";
import { linkGuestApplications } from "@/lib/link-guest-applications";
import {
  checkRateLimit,
  createRateLimitKey,
  createRateLimitHeaders,
  RATE_LIMIT_PRESETS,
} from "@/lib/rate-limit";

// POST /api/portal/auth/register - Register new candidate account
export async function POST(request: Request) {
  try {
    // Rate limit registration attempts
    const rateLimitKey = createRateLimitKey(request, "portal-register");
    const rateLimitResult = checkRateLimit(rateLimitKey, RATE_LIMIT_PRESETS.auth);

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { success: false, error: "Too many registration attempts. Please try again later." },
        { status: 429, headers: createRateLimitHeaders(rateLimitResult) }
      );
    }

    const body = await request.json();
    const { email, password, fullName, phone } = body;

    // Validate required fields
    if (!email || !password || !fullName) {
      return NextResponse.json(
        { success: false, error: "Email, password, and full name are required" },
        { status: 400 }
      );
    }

    // Validate email format
    if (!validateEmail(email)) {
      return NextResponse.json(
        { success: false, error: "Invalid email format" },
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

    // Check if account already exists
    const existingAccount = await prisma.candidateAccount.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingAccount) {
      return NextResponse.json(
        { success: false, error: "An account with this email already exists" },
        { status: 409 }
      );
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Generate verification token
    const verificationToken = generateToken();

    // Create account
    const account = await prisma.candidateAccount.create({
      data: {
        email: email.toLowerCase(),
        passwordHash,
        fullName,
        phone: phone || null,
        verificationToken,
        isEmailVerified: false,
      },
    });

    // Link any guest applications made with the same email to this new account
    await linkGuestApplications(account);

    // Send verification email - MUST succeed or registration fails
    try {
      await sendVerificationEmail(account.email, account.fullName, verificationToken);
    } catch (emailError) {
      // Rollback: delete the account if email fails
      await prisma.candidateAccount.delete({ where: { id: account.id } });
      console.error("Failed to send verification email:", emailError);
      return NextResponse.json(
        { success: false, error: "Failed to send verification email. Please try again." },
        { status: 500 }
      );
    }

    // Create session and set cookie only after email is sent
    await createSession({
      id: account.id,
      email: account.email,
      fullName: account.fullName,
    });

    return NextResponse.json({
      success: true,
      data: {
        id: account.id,
        email: account.email,
        fullName: account.fullName,
        isEmailVerified: account.isEmailVerified,
      },
      message: "Account created successfully. Please check your email to verify your account.",
    });
  } catch (error) {
    console.error("Error registering candidate:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create account" },
      { status: 500 }
    );
  }
}
