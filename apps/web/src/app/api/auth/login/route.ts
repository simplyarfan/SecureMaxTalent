import { NextResponse } from "next/server";
import { loginUser } from "@/lib/auth";
import { checkSharedRateLimit, getClientIP, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";
import { createLogger } from "@/lib/logger";

const logger = createLogger("auth");

/**
 * A whole office often shares one internet address, so the strict limit is per
 * person (email + address). The looser per-address limit still stops one machine
 * from guessing passwords across many accounts.
 */
const LOGIN_ADDRESS_LIMIT = { limit: 30, windowMs: 15 * 60 * 1000 };

export async function POST(request: Request) {
  let email: string | undefined;
  try {
    const body = await request.json();
    const password = body.password;
    const remember = body.remember === true;
    email = body.email;

    // Rate limiting - prevent brute force attacks
    const clientIP = getClientIP(request);
    const emailKey = typeof email === "string" ? email.trim().toLowerCase() : "";
    const addressLimit = await checkSharedRateLimit(`login:${clientIP}`, LOGIN_ADDRESS_LIMIT);
    const rateLimitResult = addressLimit.success && emailKey
      ? await checkSharedRateLimit(`login:${clientIP}:${emailKey}`, RATE_LIMIT_PRESETS.auth)
      : addressLimit;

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
