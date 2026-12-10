import { NextResponse } from "next/server";
import crypto from "crypto";
import { getMicrosoftAuthUrl } from "@/lib/microsoft-graph";

const STATE_COOKIE_MAX_AGE_SECONDS = 10 * 60; // 10 minutes

// GET /api/auth/microsoft/login - Start "Continue with Microsoft" sign-in.
// The callback's "login" mode finds the user by their Microsoft email.
export async function GET(request: Request) {
  try {
    if (!process.env.MICROSOFT_CLIENT_ID) {
      return NextResponse.redirect(
        new URL("/login?error=microsoft_not_configured", process.env.NEXT_PUBLIC_APP_URL)
      );
    }

    // CSRF state; no user id yet because nobody is signed in
    const state = crypto.randomBytes(16).toString("hex");
    const response = NextResponse.redirect(getMicrosoftAuthUrl(state, "login"));
    response.cookies.set("oauth_state", `${state}:`, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: STATE_COOKIE_MAX_AGE_SECONDS,
    });
    // Carry "Keep me signed in" through the Microsoft round trip
    if (new URL(request.url).searchParams.get("remember") === "1") {
      response.cookies.set("oauth_remember", "1", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: STATE_COOKIE_MAX_AGE_SECONDS,
      });
    }
    return response;
  } catch (error) {
    console.error("Microsoft login error:", error);
    return NextResponse.redirect(
      new URL("/login?error=microsoft_login_failed", process.env.NEXT_PUBLIC_APP_URL)
    );
  }
}
