import { NextResponse } from "next/server";
import { registerUser, generateToken, setAuthCookie } from "@/lib/auth";
import {
  checkRateLimit,
  createRateLimitKey,
  createRateLimitHeaders,
  RATE_LIMIT_PRESETS,
  getClientIP,
} from "@/lib/rate-limit";
import { createLogger } from "@/lib/logger";

const logger = createLogger("auth");

export async function POST(request: Request) {
  let email: string | undefined;
  try {
    // Rate limit registration attempts
    const rateLimitKey = createRateLimitKey(request, "register");
    const rateLimitResult = checkRateLimit(rateLimitKey, RATE_LIMIT_PRESETS.auth);

    if (!rateLimitResult.success) {
      logger.securityEvent("rate_limit_exceeded", "medium", { ip: getClientIP(request), endpoint: "register" });
      return NextResponse.json(
        { success: false, error: "Too many registration attempts. Please try again later." },
        { status: 429, headers: createRateLimitHeaders(rateLimitResult) }
      );
    }

    const body = await request.json();
    const password = body.password;
    const fullName = body.fullName;
    email = body.email;

    if (!email || !password || !fullName) {
      return NextResponse.json(
        { success: false, error: "Email, password, and full name are required" },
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

    const result = await registerUser({ email, password, fullName });

    if (!result.success || !result.user) {
      logger.authEvent("register", false, { email, reason: result.error });
      return NextResponse.json(
        { success: false, error: result.error },
        { status: 400 }
      );
    }

    // Generate JWT and set cookie
    const token = generateToken({
      userId: result.user.id,
      email: result.user.email,
      role: result.user.role,
      companyId: result.user.companyId,
    });
    await setAuthCookie(token);

    logger.authEvent("register", true, { userId: result.user.id, email });
    return NextResponse.json({
      success: true,
      user: result.user,
      message: "Account created successfully. Please check your email to verify your account.",
    });
  } catch (error) {
    logger.error("Registration failed", error as Error, { email });
    return NextResponse.json(
      { success: false, error: "An unexpected error occurred" },
      { status: 500 }
    );
  }
}
