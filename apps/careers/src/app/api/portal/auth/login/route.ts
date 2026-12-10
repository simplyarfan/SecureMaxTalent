import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { verifyPassword, createSession } from "@/lib/portal-auth";
import { linkGuestApplications } from "@/lib/link-guest-applications";
import { checkRateLimit, getClientIP, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";

// POST /api/portal/auth/login - Login to candidate portal
export async function POST(request: Request) {
  try {
    // Rate limiting - prevent brute force attacks
    const clientIP = getClientIP(request);
    const rateLimitResult = checkRateLimit(`portal-login:${clientIP}`, RATE_LIMIT_PRESETS.auth);

    if (!rateLimitResult.success) {
      const retryAfter = Math.ceil((rateLimitResult.resetTime - Date.now()) / 1000);
      return NextResponse.json(
        {
          success: false,
          error: "Too many login attempts. Please try again later.",
          retryAfter
        },
        {
          status: 429,
          headers: {
            "Retry-After": retryAfter.toString(),
          }
        }
      );
    }

    const body = await request.json();
    const { email, password } = body;

    // Validate required fields
    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "Email and password are required" },
        { status: 400 }
      );
    }

    // Find account
    const account = await prisma.candidateAccount.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!account) {
      return NextResponse.json(
        { success: false, error: "Invalid email or password" },
        { status: 401 }
      );
    }

    // Check if account has a password set
    if (!account.passwordHash) {
      return NextResponse.json(
        { success: false, error: "Account not set up for password login" },
        { status: 401 }
      );
    }

    // Verify password
    const isValid = await verifyPassword(password, account.passwordHash);
    if (!isValid) {
      return NextResponse.json(
        { success: false, error: "Invalid email or password" },
        { status: 401 }
      );
    }

    // Applications made as a guest with this email show up once the email is proven theirs
    if (account.isEmailVerified) await linkGuestApplications(account);

    // Create session and set cookie
    await createSession({
      id: account.id,
      email: account.email,
      fullName: account.fullName,
    });

    // Get candidate profiles associated with this account
    const candidates = await prisma.candidate.findMany({
      where: { accountId: account.id },
      select: {
        id: true,
        companyId: true,
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        id: account.id,
        email: account.email,
        fullName: account.fullName,
        phone: account.phone,
        avatarUrl: account.avatarUrl,
        isEmailVerified: account.isEmailVerified,
        candidates,
      },
    });
  } catch (error) {
    console.error("Error logging in:", error);
    return NextResponse.json(
      { success: false, error: "Failed to login" },
      { status: 500 }
    );
  }
}
