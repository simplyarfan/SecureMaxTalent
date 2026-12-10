import { after, NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getAuthToken, revokeToken } from "@/lib/auth";

const EXPIRED_COOKIE = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 0,
};

const SIGNED_OUT_PATH = "/login?signedOut=1";

/** Ends the session on the server. The shared-cache write runs after the response, so it never slows sign-out down. */
async function endSession(): Promise<void> {
  try {
    const token = await getAuthToken();
    if (!token) return;
    const pending = revokeToken(token);
    after(() => pending.catch((error) => console.error("Couldn't revoke session on logout:", error)));
  } catch (error) {
    console.error("Couldn't revoke session on logout:", error);
  }
}

function expireCookies(response: NextResponse): NextResponse {
  response.cookies.set("auth_token", "", EXPIRED_COOKIE);
  response.cookies.set("demo_user_id", "", EXPIRED_COOKIE);
  return response;
}

/**
 * GET /api/auth/logout
 * The sign-out button navigates here: one round trip clears the cookie and lands on the sign-in page.
 * Only same-site navigations count, so another site can't sign someone out with a link.
 */
export async function GET(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site") {
    return NextResponse.redirect(new URL("/dashboard", request.url), 303);
  }
  await endSession();
  return expireCookies(NextResponse.redirect(new URL(SIGNED_OUT_PATH, request.url), 303));
}

/**
 * POST /api/auth/logout
 * Same as above for scripts and older callers. Always answers success:
 * signing out must never leave someone stuck signed in.
 */
export async function POST() {
  await endSession();
  return expireCookies(NextResponse.json({ success: true }));
}
