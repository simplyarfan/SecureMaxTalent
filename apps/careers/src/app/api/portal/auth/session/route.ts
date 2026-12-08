import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";

/**
 * GET /api/portal/auth/session - Lightweight sign-in check for public pages.
 * Always 200, so anonymous visitors don't trigger console errors.
 */
export async function GET() {
  const session = await getSession();
  return NextResponse.json(
    { success: true, data: { authenticated: Boolean(session) } },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
