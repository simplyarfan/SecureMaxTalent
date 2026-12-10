import { NextResponse } from "next/server";
import { loginUser } from "@/lib/auth";
import { checkSharedRateLimit, getClientIP, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";
import { createLogger } from "@/lib/logger";

const logger = createLogger("auth");

export async function POST(request: Request) {
  let email: string | undefined;
  try {
    // Rate limiting - prevent brute force attacks
    const clientIP = getClientIP(request);
    const rateLimitResult = await checkSharedRateLimit(`login:${clientIP}`, RATE_LIMIT_PRESETS.auth);

    if (!rateLimitResult.success) {
      const retryAfter = Math.ceil((rateLimitResult.resetTime - Date.now()) / 1000);
      logger.securityEvent("rate_limit_exceeded", "medium", { ip: clientIP, endpoint: "login" });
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
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": rateLimitResult.resetTime.toString(),
          }
        }
      );
    }

    const body = await request.json();
    const password = body.password;
    const remember = body.remember === true;
    email = body.email;

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "Email and password are required" },
        { status: 400 }
      );
    }

    const result = await loginUser(email, password, remember);

    if (!result.success) {
      logger.authEvent("login", false, { email, reason: result.error });
      return NextResponse.json(
        { success: false, error: result.error },
        { status: 401 }
      );
    }

    logger.authEvent("login", true, { userId: result.user?.id, email });
    return NextResponse.json({
      success: true,
      user: result.user,
    });
  } catch (error) {
    logger.error("Login failed", error as Error, { email });
    return NextResponse.json(
      { success: false, error: "An unexpected error occurred" },
      { status: 500 }
    );
  }
}
