import { NextResponse } from "next/server";
import { resetPassword } from "@/lib/auth";
import { checkSharedRateLimit, getClientIP, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const limit = await checkSharedRateLimit(`reset-password:${getClientIP(request)}`, RATE_LIMIT_PRESETS.auth);
    if (!limit.success) {
      const retryAfter = Math.ceil((limit.resetTime - Date.now()) / 1000);
      return NextResponse.json(
        { success: false, error: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(retryAfter) } }
      );
    }

    const body = await request.json();
    const { token, password } = body;

    if (!token || !password) {
      return NextResponse.json(
        { success: false, error: "Token and new password are required" },
        { status: 400 }
      );
    }

    const result = await resetPassword(token, password);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Password reset successfully. You can now sign in with your new password.",
    });
  } catch (error) {
    console.error("Password reset error:", error);
    return NextResponse.json(
      { success: false, error: "An unexpected error occurred" },
      { status: 500 }
    );
  }
}
