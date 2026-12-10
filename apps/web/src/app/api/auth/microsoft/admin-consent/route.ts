import { NextResponse } from "next/server";
import crypto from "crypto";
import { getCurrentUser } from "@/lib/auth";
import { getAdminConsentUrl } from "@/lib/microsoft-graph";

const OAUTH_STATE_MAX_AGE_SECONDS = 10 * 60;

// GET /api/auth/microsoft/admin-consent - Send an admin to Microsoft to approve
// the mail, calendar and Teams permissions once for everyone at SecureMax
export async function GET() {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.redirect(new URL("/login", appUrl));
    }
    if (user.role !== "ADMIN") {
      return NextResponse.redirect(new URL("/dashboard/settings?error=admin_only", appUrl));
    }

    const state = crypto.randomBytes(16).toString("hex");
    const response = NextResponse.redirect(getAdminConsentUrl(state));
    response.cookies.set("oauth_state", `${state}:${user.id}`, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: OAUTH_STATE_MAX_AGE_SECONDS,
    });
    return response;
  } catch (error) {
    console.error("Microsoft admin consent error:", error);
    return NextResponse.redirect(
      new URL("/dashboard/settings?error=microsoft_connect_failed", appUrl)
    );
  }
}
