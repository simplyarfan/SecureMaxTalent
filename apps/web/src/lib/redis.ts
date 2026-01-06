/**
 * Redis Caching Layer
 *
 * Re-exports from shared @apex-talent/utils/cache package.
 * This file is kept for backwards compatibility with existing imports.
 *
 * @deprecated Import directly from '@apex-talent/utils/cache' instead
 */

export {
  // Cache operations
  cacheGet,
  cacheSet,
  cacheDelete,
  cacheInvalidatePattern,
  cacheAside,
  cacheIncrement,
  // Redis rate limiting
  checkRedisRateLimit as checkRateLimit,
  // Health check
  redisHealthCheck,
  getRedisClient,
  // Constants
  CACHE_KEYS,
  CACHE_TTL,
  // Types
  type RedisRateLimitResult,
  // Presence tracking
  updatePresence,
  isUserOnline,
  getOnlineUsers,
  removePresence,
} from "@apex-talent/utils/cache";
