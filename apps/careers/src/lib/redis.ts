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
  // Health check
  redisHealthCheck,
  // Constants
  CACHE_KEYS,
  CACHE_TTL,
} from "@apex-talent/utils/cache";
