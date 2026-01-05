// Export new @nestjs/throttler-based guard
export { CustomThrottlerGuard } from "./custom-throttler.guard";

// Legacy exports (deprecated - kept for backward compatibility)
export {
  ThrottleGuard,
  RateLimit,
  RateLimitPresets,
  RATE_LIMIT_KEY,
} from "./throttle.guard";
export type { RateLimitConfig } from "./throttle.guard";
