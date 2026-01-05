/**
 * Redis caching layer using Upstash
 * Provides fast, serverless-friendly caching for API responses
 *
 * Setup:
 * 1. Create a free Redis database at https://console.upstash.com
 * 2. Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to your .env
 */

import { Redis } from "@upstash/redis";

// Initialize Redis client (lazy initialization for environments without Redis)
let redis: Redis | null = null;

function getRedis(): Redis | null {
  if (redis) return redis;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    console.warn("[Redis] Missing UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN - caching disabled");
    return null;
  }

  redis = new Redis({ url, token });
  return redis;
}

// Cache key prefixes for organization
export const CACHE_KEYS = {
  // Public career pages - cached per company
  careerJobs: (companyId: string) => `career:jobs:${companyId}`,
  careerJob: (jobId: string) => `career:job:${jobId}`,
  careerCompany: (companyId: string) => `career:company:${companyId}`,

  // All public jobs (no company filter)
  allPublicJobs: () => `career:jobs:all`,
} as const;

// Default TTL values (in seconds)
export const CACHE_TTL = {
  MICRO: 10, // 10 seconds - for rapid navigation caching
  TINY: 30, // 30 seconds - for authenticated list APIs
  SHORT: 60, // 1 minute - for frequently changing data
  MEDIUM: 300, // 5 minutes - for moderately changing data
  LONG: 900, // 15 minutes - for stable data
  VERY_LONG: 3600, // 1 hour - for rarely changing data
  DAY: 86400, // 24 hours - for static data
} as const;

/**
 * Get cached value
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedis();
  if (!client) return null;

  try {
    const data = await client.get<T>(key);
    return data;
  } catch (error) {
    console.error(`[Redis] Error getting key ${key}:`, error);
    return null;
  }
}

/**
 * Set cached value with optional TTL
 */
export async function cacheSet<T>(
  key: string,
  value: T,
  ttlSeconds: number = CACHE_TTL.MEDIUM
): Promise<boolean> {
  const client = getRedis();
  if (!client) return false;

  try {
    await client.set(key, value, { ex: ttlSeconds });
    return true;
  } catch (error) {
    console.error(`[Redis] Error setting key ${key}:`, error);
    return false;
  }
}

/**
 * Delete cached value(s)
 */
export async function cacheDelete(...keys: string[]): Promise<boolean> {
  const client = getRedis();
  if (!client) return false;

  try {
    await client.del(...keys);
    return true;
  } catch (error) {
    console.error(`[Redis] Error deleting keys:`, error);
    return false;
  }
}

/**
 * Invalidate all cache keys matching a pattern
 * Use sparingly - SCAN is expensive
 */
export async function cacheInvalidatePattern(pattern: string): Promise<number> {
  const client = getRedis();
  if (!client) return 0;

  try {
    let cursor: number = 0;
    let deletedCount = 0;

    do {
      const result = await client.scan(cursor, { match: pattern, count: 100 });
      cursor = Number(result[0]);
      const keys = result[1] as string[];

      if (keys.length > 0) {
        await client.del(...keys);
        deletedCount += keys.length;
      }
    } while (cursor !== 0);

    return deletedCount;
  } catch (error) {
    console.error(`[Redis] Error invalidating pattern ${pattern}:`, error);
    return 0;
  }
}

/**
 * Cache-aside pattern helper
 * Tries to get from cache, if miss, calls fetcher and caches result
 */
export async function cacheAside<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlSeconds: number = CACHE_TTL.MEDIUM
): Promise<T> {
  // Try cache first
  const cached = await cacheGet<T>(key);
  if (cached !== null) {
    return cached;
  }

  // Cache miss - fetch fresh data
  const data = await fetcher();

  // Cache the result (fire and forget)
  cacheSet(key, data, ttlSeconds).catch(() => {});

  return data;
}

/**
 * Health check for Redis connection
 */
export async function redisHealthCheck(): Promise<boolean> {
  const client = getRedis();
  if (!client) return false;

  try {
    await client.ping();
    return true;
  } catch (error) {
    console.error("[Redis] Health check failed:", error);
    return false;
  }
}
