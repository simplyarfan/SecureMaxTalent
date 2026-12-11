import { NextResponse } from "next/server";

// Never cached: the answer has to come from whichever deployment is live right now
export const dynamic = "force-dynamic";

/** GET /api/version - the build that is live now, so open tabs can tell when a new one ships. */
export function GET() {
  return NextResponse.json(
    { buildId: process.env.NEXT_PUBLIC_BUILD_ID ?? null },
    { headers: { "Cache-Control": "no-store" } }
  );
}
