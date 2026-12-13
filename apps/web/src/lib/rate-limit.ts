/**
 * Rate Limiting
 *
 * Re-exports from shared @apex-talent/utils/rate-limit package.
 * This file is kept for backwards compatibility with existing imports.
 *
 * @deprecated Import directly from '@apex-talent/utils/rate-limit' instead
 */

import { checkRedisRateLimit } from "@apex-talent/utils/cache";
import { RATE_LIMIT_PRESETS as PRESETS } from "@apex-talent/utils/rate-limit";
import type { RateLimitConfig as SharedRateLimitConfig, RateLimitResult as SharedRateLimitResult } from "@apex-talent/utils/rate-limit";

export {
  checkRateLimit,
  resetRateLimit,
  getRateLimitStatus,
  getClientIP,
  createRateLimitKey,
  createRateLimitHeaders,
  RATE_LIMIT_PRESETS,
  type RateLimitConfig,
  type RateLimitResult,
} from "@apex-talent/utils/rate-limit";


/**
 * Rate limit that holds across every server instance, kept in the database.
 * The in-memory checkRateLimit only counts requests that land on one instance,
 * and Vercel runs many, so sign-in and code endpoints use this one instead.
 */
export async function checkSharedRateLimit(
  identifier: string,
  config: SharedRateLimitConfig
): Promise<SharedRateLimitResult> {
  const result = await checkRedisRateLimit(identifier, config.limit, Math.ceil(config.windowMs / 1000));
  return { success: result.allowed, remaining: result.remaining, resetTime: Date.now() + result.resetIn * 1000 };
}

/**
 * Per-user limit for routes that call the AI provider, which costs money per call.
 * Returns a 429 response when the user is over the limit, or null to carry on.
 */
export async function limitAiRequests(userId: string): Promise<Response | null> {
  const result = await checkSharedRateLimit(`ai:${userId}`, PRESETS.heavy);
  if (result.success) return null;
  const retryAfter = Math.max(1, Math.ceil((result.resetTime - Date.now()) / 1000));
  return Response.json(
    { success: false, error: "You're doing that a lot. Try again in a minute." },
    { status: 429, headers: { "Retry-After": String(retryAfter) } }
  );
}
