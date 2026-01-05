/**
 * Rate Limiting
 *
 * Re-exports from shared @apex-talent/utils/rate-limit package.
 * This file is kept for backwards compatibility with existing imports.
 *
 * @deprecated Import directly from '@apex-talent/utils/rate-limit' instead
 */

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
