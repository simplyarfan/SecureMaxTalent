import { STAFF_APP_URL } from "@/lib/site";

const INVITE_TIMEOUT_MS = 20_000;

/**
 * Asks the HR app to send the invite (and make the Teams meeting) for a just-booked interview.
 * Best effort: if it isn't configured or fails, the hiring team still sees a Send invite button.
 */
export async function requestBookingInvite(interviewId: string): Promise<boolean> {
  const secret = process.env.INTERNAL_API_SECRET;
  if (!secret || !STAFF_APP_URL) return false;
  try {
    const res = await fetch(`${STAFF_APP_URL}/api/internal/interviews/${encodeURIComponent(interviewId)}/booked`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(INVITE_TIMEOUT_MS),
    });
    if (!res.ok) console.warn("Booking invite not sent:", res.status);
    return res.ok;
  } catch (err) {
    console.warn("Booking invite request failed:", err instanceof Error ? err.message : err);
    return false;
  }
}
