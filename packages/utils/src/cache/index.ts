/**
 * Shared Redis Cache Layer
 *
 * Provides serverless-friendly caching using Upstash Redis.
 * Includes cache-aside pattern, rate limiting helpers, and organized cache keys.
 *
 * @module @apex-talent/utils/cache
 */

import { Redis } from "@upstash/redis";

// ============================================
// Client Initialization
// ============================================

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

// ============================================
// Cache Key Prefixes
// ============================================

/**
 * Organized cache key generators for different data types
 */
export const CACHE_KEYS = {
  // HR Dashboard - Job listings
  jobs: (companyId: string) => `jobs:${companyId}`,
  job: (jobId: string) => `job:${jobId}`,
  jobApplicants: (jobId: string) => `job:applicants:${jobId}`,

  // HR Dashboard - Candidates
  candidates: (companyId: string) => `candidates:${companyId}`,
  candidate: (candidateId: string) => `candidate:${candidateId}`,

  // HR Dashboard - Stats
  dashboardStats: (companyId: string) => `dashboard:stats:${companyId}`,

  // HR Dashboard - User & Sessions
  user: (userId: string) => `user:${userId}`,
  interviews: (companyId: string) => `interviews:${companyId}`,
  emails: (companyId: string) => `emails:${companyId}`,
  activities: (companyId: string) => `activities:${companyId}`,

  // Public Careers Portal
  careerJobs: (companyId: string) => `career:jobs:${companyId}`,
  careerJob: (jobId: string) => `career:job:${jobId}`,
  careerCompany: (companyId: string) => `career:company:${companyId}`,
  allPublicJobs: () => `career:jobs:all`,

  // Rate Limiting
  rateLimit: (identifier: string) => `ratelimit:${identifier}`,
} as const;

// ============================================
// TTL Configuration
// ============================================

/**
 * Default TTL values (in seconds) for different cache scenarios
 */
export const CACHE_TTL = {
  /** 10 seconds - for rapid navigation caching */
  MICRO: 10,
  /** 30 seconds - for authenticated list APIs */
  TINY: 30,
  /** 1 minute - for frequently changing data */
  SHORT: 60,
  /** 5 minutes - for moderately changing data */
  MEDIUM: 300,
  /** 15 minutes - for stable data */
  LONG: 900,
  /** 1 hour - for rarely changing data */
  VERY_LONG: 3600,
  /** 24 hours - for static data */
  DAY: 86400,
} as const;

// ============================================
// Core Cache Operations
// ============================================

/**
 * Get a cached value by key
 * @returns The cached value or null if not found/error
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedis();
  if (!client) return null;

  try {
    return await client.get<T>(key);
  } catch (error) {
    console.error(`[Redis] Error getting key ${key}:`, error);
    return null;
  }
}

/**
 * Set a cached value with optional TTL
 * @param key - Cache key
 * @param value - Value to cache
 * @param ttlSeconds - Time to live in seconds (default: 5 minutes)
 * @returns true if successful, false otherwise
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
 * Delete one or more cached values
 * @param keys - Keys to delete
 * @returns true if successful, false otherwise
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
 * @param pattern - Glob pattern to match (e.g., "jobs:*")
 * @returns Number of keys deleted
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

// ============================================
// Cache Patterns
// ============================================

/**
 * Cache-aside pattern helper
 * Tries to get from cache, if miss, calls fetcher and caches result
 *
 * @param key - Cache key
 * @param fetcher - Function to fetch fresh data on cache miss
 * @param ttlSeconds - Time to live for cached data
 * @returns The cached or freshly fetched data
 *
 * @example
 * const jobs = await cacheAside(
 *   CACHE_KEYS.jobs(companyId),
 *   () => prisma.job.findMany({ where: { companyId } }),
 *   CACHE_TTL.MEDIUM
 * );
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
 * Increment a counter (useful for rate limiting, analytics)
 * @param key - Counter key
 * @param ttlSeconds - Optional TTL for new counters
 * @returns Current counter value
 */
export async function cacheIncrement(
  key: string,
  ttlSeconds?: number
): Promise<number> {
  const client = getRedis();
  if (!client) return 0;

  try {
    const value = await client.incr(key);
    if (ttlSeconds && value === 1) {
      await client.expire(key, ttlSeconds);
    }
    return value;
  } catch (error) {
    console.error(`[Redis] Error incrementing key ${key}:`, error);
    return 0;
  }
}

// ============================================
// Rate Limiting (Redis-based)
// ============================================

export interface RedisRateLimitResult {
  allowed: boolean;
  remaining: number;
  resetIn: number;
}

/**
 * Check rate limit using Redis (distributed)
 * Falls back to allowing all requests if Redis is unavailable
 *
 * @param identifier - Unique identifier (e.g., IP address, user ID)
 * @param maxRequests - Maximum requests allowed in window
 * @param windowSeconds - Time window in seconds
 */
export async function checkRedisRateLimit(
  identifier: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RedisRateLimitResult> {
  const client = getRedis();
  if (!client) {
    // If Redis is not available, allow all requests
    return { allowed: true, remaining: maxRequests, resetIn: 0 };
  }

  const key = CACHE_KEYS.rateLimit(identifier);

  try {
    const current = await client.incr(key);

    if (current === 1) {
      await client.expire(key, windowSeconds);
    }

    const ttl = await client.ttl(key);
    const remaining = Math.max(0, maxRequests - current);
    const allowed = current <= maxRequests;

    return { allowed, remaining, resetIn: ttl };
  } catch (error) {
    console.error(`[Redis] Rate limit error for ${identifier}:`, error);
    return { allowed: true, remaining: maxRequests, resetIn: 0 };
  }
}

// ============================================
// Health Check
// ============================================

/**
 * Check if Redis connection is healthy
 * @returns true if Redis is accessible, false otherwise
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

/**
 * Get the raw Redis client (for advanced operations)
 * @returns Redis client or null if not configured
 */
export function getRedisClient(): Redis | null {
  return getRedis();
}

// ============================================
// Presence Tracking
// ============================================

const PRESENCE_TTL = 35; // 35 seconds TTL - user must heartbeat every 30s
const PRESENCE_KEY_PREFIX = "presence:";
const PRESENCE_COMPANY_KEY_PREFIX = "presence:company:";

/**
 * Update user presence (heartbeat)
 * @param userId - User ID
 * @param companyId - Company ID (for querying all online users in company)
 * @returns true if successful
 */
export async function updatePresence(
  userId: string,
  companyId: string
): Promise<boolean> {
  const client = getRedis();
  if (!client) return false;

  try {
    const now = Date.now();
    const userKey = `${PRESENCE_KEY_PREFIX}${userId}`;
    const companyKey = `${PRESENCE_COMPANY_KEY_PREFIX}${companyId}`;

    // Set individual user presence with TTL
    await client.set(userKey, now.toString(), { ex: PRESENCE_TTL });

    // Add user to company's online users set with score as timestamp
    await client.zadd(companyKey, { score: now, member: userId });

    // Cleanup: remove expired members (older than PRESENCE_TTL seconds)
    const cutoff = now - PRESENCE_TTL * 1000;
    await client.zremrangebyscore(companyKey, 0, cutoff);

    return true;
  } catch (error) {
    console.error(`[Redis] Error updating presence for ${userId}:`, error);
    return false;
  }
}

/**
 * Check if a user is online
 * @param userId - User ID
 * @returns true if user is online
 */
export async function isUserOnline(userId: string): Promise<boolean> {
  const client = getRedis();
  if (!client) return false;

  try {
    const userKey = `${PRESENCE_KEY_PREFIX}${userId}`;
    const exists = await client.exists(userKey);
    return exists === 1;
  } catch (error) {
    console.error(`[Redis] Error checking presence for ${userId}:`, error);
    return false;
  }
}

/**
 * Get all online users for a company
 * @param companyId - Company ID
 * @returns Array of online user IDs
 */
export async function getOnlineUsers(companyId: string): Promise<string[]> {
  const client = getRedis();
  if (!client) return [];

  try {
    const companyKey = `${PRESENCE_COMPANY_KEY_PREFIX}${companyId}`;
    const now = Date.now();
    const cutoff = now - PRESENCE_TTL * 1000;

    // Clean up expired members first
    await client.zremrangebyscore(companyKey, 0, cutoff);

    // Get all active members
    const members = await client.zrange(companyKey, 0, -1);
    return members as string[];
  } catch (error) {
    console.error(`[Redis] Error getting online users for company ${companyId}:`, error);
    return [];
  }
}

/**
 * Remove user presence (on logout)
 * @param userId - User ID
 * @param companyId - Company ID
 * @returns true if successful
 */
export async function removePresence(
  userId: string,
  companyId: string
): Promise<boolean> {
  const client = getRedis();
  if (!client) return false;

  try {
    const userKey = `${PRESENCE_KEY_PREFIX}${userId}`;
    const companyKey = `${PRESENCE_COMPANY_KEY_PREFIX}${companyId}`;

    await client.del(userKey);
    await client.zrem(companyKey, userId);

    return true;
  } catch (error) {
    console.error(`[Redis] Error removing presence for ${userId}:`, error);
    return false;
  }
}
