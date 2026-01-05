import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMicrosoftAuthUrl } from "@/lib/microsoft-graph";
import crypto from "crypto";

// GET /api/auth/microsoft/connect - Initiate Microsoft OAuth for email connection
export async function GET() {
  try {
    // Verify user is authenticated
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.redirect(new URL("/login", process.env.NEXT_PUBLIC_APP_URL));
    }

    // Generate state token for CSRF protection
    const state = crypto.randomBytes(16).toString("hex");

    // Store state in a cookie for verification
    const authUrl = getMicrosoftAuthUrl(state, "connect");

    const response = NextResponse.redirect(authUrl);
    response.cookies.set("oauth_state", `${state}:${user.id}`, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 600, // 10 minutes
    });

    return response;
  } catch (error) {
    console.error("Microsoft connect error:", error);
    return NextResponse.redirect(
      new URL("/dashboard/settings?error=microsoft_connect_failed", process.env.NEXT_PUBLIC_APP_URL)
    );
  }
}
