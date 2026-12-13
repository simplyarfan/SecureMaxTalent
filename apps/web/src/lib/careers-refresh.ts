/**
 * Tells the careers site to show job changes now instead of after its 5 minute refresh.
 * Best effort: if it isn't configured or fails, the site still catches up on its own.
 */
const REFRESH_TIMEOUT_MS = 5_000;

export function refreshCareersSite(jobId?: string): void {
  const secret = process.env.INTERNAL_API_SECRET;
  const careersUrl = (process.env.NEXT_PUBLIC_CAREERS_URL || "").replace(/\/$/, "");
  if (!secret || !careersUrl) return;
  fetch(`${careersUrl}/api/internal/revalidate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({ jobId }),
    signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
  }).catch((err) => console.warn("Careers refresh failed:", err instanceof Error ? err.message : err));
}
