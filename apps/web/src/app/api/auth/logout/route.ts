import { NextResponse } from "next/server";
import { getAuthToken, revokeToken } from "@/lib/auth";

const EXPIRED_COOKIE = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 0,
};

/**
 * POST /api/auth/logout
 * Ends the session on the server too, so a copied cookie stops working, then clears it here.
 * Always answers success: signing out must never leave someone stuck signed in.
 */
export async function POST() {
  try {
    const token = await getAuthToken();
    if (token) await revokeToken(token);
  } catch (error) {
    console.error("Couldn't revoke session on logout:", error);
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set("auth_token", "", EXPIRED_COOKIE);
  response.cookies.set("demo_user_id", "", EXPIRED_COOKIE);
  // Nothing from a signed-in page should be served from the browser cache after this
  response.headers.set("Clear-Site-Data", '"cache"');
  return response;
}
