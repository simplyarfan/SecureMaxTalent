import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { generateEmailVerifyToken } from "@/lib/auth";
import { sendVerificationEmail } from "@/lib/smtp-email";
import { checkSharedRateLimit, getClientIP, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";
import { createLogger } from "@/lib/logger";
import crypto from "crypto";

const logger = createLogger("auth");

/**
 * Hash a token using SHA-256 for secure storage
 */
function hashTokenForStorage(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function POST(request: Request) {
  let email: string | undefined;
  try {
    // Rate limiting - prevent abuse
    const clientIP = getClientIP(request);
    const rateLimitResult = await checkSharedRateLimit(`resend-verification:${clientIP}`, RATE_LIMIT_PRESETS.auth);

    if (!rateLimitResult.success) {
      const retryAfter = Math.ceil((rateLimitResult.resetTime - Date.now()) / 1000);
      logger.securityEvent("rate_limit_exceeded", "medium", { ip: clientIP, endpoint: "resend-verification" });
      return NextResponse.json(
        {
          success: false,
          error: "Too many requests. Please try again later.",
          retryAfter
        },
        {
          status: 429,
          headers: {
            "Retry-After": retryAfter.toString(),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": rateLimitResult.resetTime.toString(),
          }
        }
      );
    }

    const body = await request.json();
    email = body.email;

    if (!email) {
      return NextResponse.json(
        { success: false, error: "Email is required" },
        { status: 400 }
      );
    }

    // Find the user
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: {
        id: true,
        email: true,
        fullName: true,
        emailVerified: true,
        isActive: true,
      },
    });

    // Always return success to prevent email enumeration
    if (!user || !user.isActive) {
      return NextResponse.json({
        success: true,
        message: "If an account exists with this email, a verification link has been sent.",
      });
    }

    // Check if already verified
    if (user.emailVerified) {
      return NextResponse.json({
        success: true,
        message: "Your email is already verified. You can sign in.",
      });
    }

    // Generate new verification token
    const { token: emailVerifyToken, expires: emailVerifyExpires } = generateEmailVerifyToken();
    const hashedEmailVerifyToken = hashTokenForStorage(emailVerifyToken);

    // Update user with new token
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerifyToken: hashedEmailVerifyToken,
        emailVerifyExpires,
      },
    });

    // Send verification email
    await sendVerificationEmail(user.email, user.fullName, emailVerifyToken);

    logger.info("Resend verification email sent", { email: user.email });

    return NextResponse.json({
      success: true,
      message: "Verification email sent. Please check your inbox.",
    });
  } catch (error) {
    logger.error("Resend verification failed", error as Error, { email });
    return NextResponse.json(
      { success: false, error: "Failed to send verification email. Please try again." },
      { status: 500 }
    );
  }
}
