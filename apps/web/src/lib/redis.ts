/**
 * Redis Caching Layer with In-Memory L1 Cache
 *
 * Provides a two-tier cache: memory (L1) → Redis (L2) → database.
 * Memory cache gives ~0ms reads. Redis provides shared cache across instances.
 * If Redis is unavailable (e.g. DNS failure), memory cache ensures fast responses.
 */

import {
  cacheGet as redisCacheGet,
  cacheSet as redisCacheSet,
  cacheDelete as redisCacheDelete,
  CACHE_TTL,
  CACHE_KEYS as KEYS,
} from "@apex-talent/utils/cache";

import { memGet, memSet, memDelete } from "./memory-cache";

/**
 * Each server instance has its own memory cache, and a write only clears the
 * memory of the instance that handled it. Keep memory entries short-lived so
 * other instances (and other users) see changes within seconds; the shared
 * cache behind it is invalidated properly on every write.
 */
const MEMORY_TTL_CAP_SECONDS = 10;

// Re-export everything unchanged from shared package
export {
  cacheGet,
  cacheSet,
  cacheInvalidatePattern,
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

/**
 * Two-tier cache-aside: Memory (L1) → Redis (L2) → Fetcher
 *
 * 1. Check memory cache (~0ms)
 * 2. Check Redis (~50-200ms, may fail)
 * 3. Call fetcher (database query)
 * 4. Store in both memory and Redis
 */
export async function cacheAside<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlSeconds: number = CACHE_TTL.MEDIUM
): Promise<T> {
  // L1: Memory cache (instant)
  const memCached = memGet<T>(key);
  if (memCached !== null) return memCached;

  // L2: Redis cache (may fail if Upstash DNS is down)
  try {
    const redisCached = await redisCacheGet<T>(key);
    if (redisCached !== null) {
      memSet(key, redisCached, Math.min(ttlSeconds, MEMORY_TTL_CAP_SECONDS));
      return redisCached;
    }
  } catch {
    // Redis unavailable, continue to fetcher
  }

  // L3: Fetch from database
  const data = await fetcher();

  // Store in memory cache (always works)
  memSet(key, data, Math.min(ttlSeconds, MEMORY_TTL_CAP_SECONDS));

  // Store in Redis (fire and forget, may fail)
  redisCacheSet(key, data, ttlSeconds).catch(() => {});

  return data;
}

/**
 * Delete from both memory and Redis caches
 */
export async function cacheDelete(...keys: string[]): Promise<void> {
  // Clear memory cache immediately
  memDelete(...keys);
  // Clear Redis (fire and forget)
  redisCacheDelete(...keys).catch(() => {});
}

/**
 * Every cached candidate list for a company (each search, filter and page has
 * its own key under this prefix). Clear it whenever a candidate, their tags,
 * communities or application stages change.
 */
export function invalidateCandidateLists(companyId: string): Promise<void> {
  return cacheDelete(`candidates:${companyId}:*`);
}

/**
 * Every cached jobs list for a company (one key per search, filter and page),
 * the job's own board, and the dashboard numbers. Clear after any job or
 * application change.
 */
export function invalidateJobCaches(companyId: string, ...jobIds: string[]): Promise<void> {
  return cacheDelete(
    `${KEYS.jobs(companyId)}*`,
    `${KEYS.dashboardStats(companyId)}*`,
    ...jobIds.map((id) => KEYS.job(id))
  );
}
