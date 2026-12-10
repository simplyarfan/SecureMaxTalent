import { NextResponse } from "next/server";
import { requestPasswordReset } from "@/lib/auth";
import { checkSharedRateLimit, getClientIP, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    // Strict rate limiting for password reset - prevent abuse
    const clientIP = getClientIP(request);
    const rateLimitResult = await checkSharedRateLimit(`password-reset:${clientIP}`, RATE_LIMIT_PRESETS.passwordReset);

    if (!rateLimitResult.success) {
      const retryAfter = Math.ceil((rateLimitResult.resetTime - Date.now()) / 1000);
      return NextResponse.json(
        {
          success: false,
          error: "Too many password reset requests. Please try again later.",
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
    const { email } = body;

    if (!email) {
      return NextResponse.json(
        { success: false, error: "Email is required" },
        { status: 400 }
      );
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { success: false, error: "Invalid email format" },
        { status: 400 }
      );
    }

    const result = await requestPasswordReset(email);

    // Always return success to prevent email enumeration
    return NextResponse.json({
      success: true,
      message: "If an account with that email exists, you will receive a password reset link shortly.",
    });
  } catch (error) {
    console.error("Password reset request error:", error);
    return NextResponse.json(
      { success: false, error: "An unexpected error occurred" },
      { status: 500 }
    );
  }
}
