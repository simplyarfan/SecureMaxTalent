import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getCalendarEvents } from "@/lib/microsoft-graph";

// Longest range one request may ask for, so nobody pulls a whole year
const MAX_RANGE_MS = 8 * 24 * 60 * 60 * 1000;

/**
 * GET /api/calendar/day?from=ISO&to=ISO - The signed-in user's own meetings in that range,
 * so they can see their day while picking interview times. Only ever their own calendar.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const from = new Date(searchParams.get("from") ?? "");
  const to = new Date(searchParams.get("to") ?? "");
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from || to.getTime() - from.getTime() > MAX_RANGE_MS) {
    return NextResponse.json({ success: false, error: "Give a valid from and to" }, { status: 400 });
  }

  if (!user.microsoftConnected) {
    return NextResponse.json({ success: true, data: { connected: false, events: [] } });
  }
  const result = await getCalendarEvents(user.id, from, to);
  if (!result.ok) {
    return NextResponse.json({
      success: true,
      data: { connected: result.reason !== "not-connected", events: [], unavailable: true },
    });
  }
  return NextResponse.json(
    { success: true, data: { connected: true, events: result.events } },
    { headers: { "Cache-Control": "private, max-age=60" } }
  );
}
