/**
 * Shared Persistent Cache Layer
 *
 * Uses PostgreSQL (via Prisma) as the distributed L2 cache and in-process
 * memory as L1. This avoids Redis/Upstash dependencies while keeping cache
 * semantics consistent across web and careers apps.
 *
 * @module @apex-talent/utils/cache
 */

import { Prisma } from "@prisma/client";
import prisma from "../db";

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
// Internal L1 Memory Cache
// ============================================

interface L1CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const l1Store = new Map<string, L1CacheEntry<unknown>>();
const L1_MAX_ENTRIES = 1000;

function l1Get<T>(key: string): T | null {
  const entry = l1Store.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    l1Store.delete(key);
    return null;
  }
  return entry.value as T;
}

// Each server instance keeps its own L1, and invalidation only reaches the
// instance that handled the write. Short L1 lifetimes keep other instances fresh.
const L1_MAX_TTL_SECONDS = 10;

function l1Set<T>(key: string, value: T, requestedTtlSeconds: number): void {
  const ttlSeconds = Math.min(requestedTtlSeconds, L1_MAX_TTL_SECONDS);
  if (ttlSeconds <= 0) return;

  if (l1Store.size >= L1_MAX_ENTRIES) {
    const firstKey = l1Store.keys().next().value;
    if (firstKey) l1Store.delete(firstKey);
  }

  l1Store.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

function wildcardToRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`);
}

function l1DeleteByPatterns(...patterns: string[]): void {
  for (const pattern of patterns) {
    if (pattern.includes("*")) {
      const regex = wildcardToRegex(pattern);
      for (const key of l1Store.keys()) {
        if (regex.test(key)) l1Store.delete(key);
      }
    } else {
      l1Store.delete(pattern);
    }
  }
}

function l1DeleteExpired(): void {
  const now = Date.now();
  for (const [key, entry] of l1Store.entries()) {
    if (entry.expiresAt <= now) {
      l1Store.delete(key);
    }
  }
}

if (typeof setInterval !== "undefined") {
  const timer = setInterval(() => l1DeleteExpired(), 60_000);
  if (typeof timer === "object" && "unref" in timer) {
    timer.unref();
  }
}

// ============================================
// Persistent Storage Initialization
// ============================================

let schemaInitPromise: Promise<void> | null = null;
let lastCleanupAt = 0;

async function ensureSchema(): Promise<void> {
  if (schemaInitPromise) return schemaInitPromise;

  schemaInitPromise = (async () => {
    // Shared cache entries
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS app_cache_entries (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS idx_app_cache_entries_expires_at
      ON app_cache_entries (expires_at)
    `);

    // Generic counters (for cacheIncrement)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS app_cache_counters (
        key TEXT PRIMARY KEY,
        value BIGINT NOT NULL,
        expires_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS idx_app_cache_counters_expires_at
      ON app_cache_counters (expires_at)
    `);

    // Distributed rate limits
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS app_rate_limits (
        identifier TEXT PRIMARY KEY,
        count INT NOT NULL,
        reset_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS idx_app_rate_limits_reset_at
      ON app_rate_limits (reset_at)
    `);

    // Presence tracking
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS app_presence (
        user_id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS idx_app_presence_company_expires
      ON app_presence (company_id, expires_at)
    `);
  })().catch((error) => {
    schemaInitPromise = null;
    throw error;
  });

  return schemaInitPromise;
}

function patternToSqlLike(pattern: string): string {
  return pattern.replace(/\*/g, "%");
}

async function cleanupExpiredRowsIfNeeded(): Promise<void> {
  const now = Date.now();
  if (now - lastCleanupAt < 60_000) return;
  lastCleanupAt = now;

  try {
    await ensureSchema();
    await Promise.all([
      prisma.$executeRaw`DELETE FROM app_cache_entries WHERE expires_at <= NOW()`,
      prisma.$executeRaw`DELETE FROM app_cache_counters WHERE expires_at IS NOT NULL AND expires_at <= NOW()`,
      prisma.$executeRaw`DELETE FROM app_rate_limits WHERE reset_at <= NOW()`,
      prisma.$executeRaw`DELETE FROM app_presence WHERE expires_at <= NOW()`,
    ]);
  } catch {
    // Cleanup is best effort only.
  }
}

// ============================================
// Core Cache Operations
// ============================================

/**
 * Get a cached value by key
 * @returns The cached value or null if not found/error
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  const l1 = l1Get<T>(key);
  if (l1 !== null) return l1;

  try {
    await ensureSchema();
    void cleanupExpiredRowsIfNeeded();

    const rows = await prisma.$queryRaw<Array<{ value: T; ttl: number | string }>>`
      SELECT
        value,
        GREATEST(1, CEIL(EXTRACT(EPOCH FROM (expires_at - NOW()))))::INT AS ttl
      FROM app_cache_entries
      WHERE key = ${key}
        AND expires_at > NOW()
      LIMIT 1
    `;

    const row = rows[0];
    if (!row) return null;

    const ttl = Math.max(1, Number(row.ttl) || 1);
    l1Set(key, row.value, ttl);
    return row.value;
  } catch (error) {
    console.error(`[Cache] Error getting key ${key}:`, error);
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
  try {
    await ensureSchema();

    const serialized = JSON.stringify(value);
    const expiresAt = new Date(Date.now() + Math.max(1, ttlSeconds) * 1000);

    await prisma.$executeRaw`
      INSERT INTO app_cache_entries (key, value, expires_at, created_at, updated_at)
      VALUES (${key}, ${serialized}::jsonb, ${expiresAt}, NOW(), NOW())
      ON CONFLICT (key)
      DO UPDATE SET
        value = EXCLUDED.value,
        expires_at = EXCLUDED.expires_at,
        updated_at = NOW()
    `;

    l1Set(key, value, ttlSeconds);
    return true;
  } catch (error) {
    console.error(`[Cache] Error setting key ${key}:`, error);
    return false;
  }
}

/**
 * Delete one or more cached values.
 * Supports wildcard patterns (e.g. `tasks:company:*`).
 *
 * @param keys - Keys or wildcard patterns
 * @returns true if successful, false otherwise
 */
export async function cacheDelete(...keys: string[]): Promise<boolean> {
  if (keys.length === 0) return true;

  l1DeleteByPatterns(...keys);

  try {
    await ensureSchema();

    const exactKeys = keys.filter((k) => !k.includes("*"));
    const wildcardKeys = keys.filter((k) => k.includes("*"));

    if (exactKeys.length > 0) {
      await prisma.$executeRaw`
        DELETE FROM app_cache_entries
        WHERE key IN (${Prisma.join(exactKeys)})
      `;
    }

    for (const pattern of wildcardKeys) {
      const likePattern = patternToSqlLike(pattern);
      await prisma.$executeRaw`
        DELETE FROM app_cache_entries
        WHERE key LIKE ${likePattern}
      `;
    }

    return true;
  } catch (error) {
    console.error("[Cache] Error deleting keys:", error);
    return false;
  }
}

/**
 * Invalidate all cache keys matching a pattern
 * @param pattern - Glob pattern to match (e.g., "jobs:*")
 * @returns Number of keys deleted
 */
export async function cacheInvalidatePattern(pattern: string): Promise<number> {
  l1DeleteByPatterns(pattern);

  try {
    await ensureSchema();

    const likePattern = patternToSqlLike(pattern);
    const rows = await prisma.$queryRaw<Array<{ count: number | string }>>`
      WITH deleted AS (
        DELETE FROM app_cache_entries
        WHERE key LIKE ${likePattern}
        RETURNING 1
      )
      SELECT COUNT(*)::INT AS count FROM deleted
    `;

    return Number(rows[0]?.count || 0);
  } catch (error) {
    console.error(`[Cache] Error invalidating pattern ${pattern}:`, error);
    return 0;
  }
}

// ============================================
// Cache Patterns
// ============================================

/**
 * Cache-aside pattern helper
 * Tries to get from cache, if miss, calls fetcher and caches result
 */
export async function cacheAside<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlSeconds: number = CACHE_TTL.MEDIUM
): Promise<T> {
  const cached = await cacheGet<T>(key);
  if (cached !== null) {
    return cached;
  }

  const data = await fetcher();
  void cacheSet(key, data, ttlSeconds);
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
  try {
    await ensureSchema();

    if (ttlSeconds && ttlSeconds > 0) {
      const rows = await prisma.$queryRaw<Array<{ value: bigint | number | string }>>`
        INSERT INTO app_cache_counters (key, value, expires_at, updated_at)
        VALUES (${key}, 1, NOW() + make_interval(secs => ${ttlSeconds}), NOW())
        ON CONFLICT (key)
        DO UPDATE SET
          value = CASE
            WHEN app_cache_counters.expires_at IS NOT NULL AND app_cache_counters.expires_at <= NOW() THEN 1
            ELSE app_cache_counters.value + 1
          END,
          expires_at = CASE
            WHEN app_cache_counters.expires_at IS NULL OR app_cache_counters.expires_at <= NOW()
              THEN NOW() + make_interval(secs => ${ttlSeconds})
            ELSE app_cache_counters.expires_at
          END,
          updated_at = NOW()
        RETURNING value
      `;

      return Number(rows[0]?.value || 0);
    }

    const rows = await prisma.$queryRaw<Array<{ value: bigint | number | string }>>`
      INSERT INTO app_cache_counters (key, value, expires_at, updated_at)
      VALUES (${key}, 1, NULL, NOW())
      ON CONFLICT (key)
      DO UPDATE SET
        value = app_cache_counters.value + 1,
        updated_at = NOW()
      RETURNING value
    `;

    return Number(rows[0]?.value || 0);
  } catch (error) {
    console.error(`[Cache] Error incrementing key ${key}:`, error);
    return 0;
  }
}

// ============================================
// Distributed Rate Limiting
// ============================================

export interface RedisRateLimitResult {
  allowed: boolean;
  remaining: number;
  resetIn: number;
}

/**
 * Check rate limit using PostgreSQL (distributed)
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
  try {
    await ensureSchema();

    const rows = await prisma.$queryRaw<Array<{ count: number | string; resetin: number | string }>>`
      INSERT INTO app_rate_limits (identifier, count, reset_at, updated_at)
      VALUES (${identifier}, 1, NOW() + make_interval(secs => ${windowSeconds}), NOW())
      ON CONFLICT (identifier)
      DO UPDATE SET
        count = CASE
          WHEN app_rate_limits.reset_at <= NOW() THEN 1
          ELSE app_rate_limits.count + 1
        END,
        reset_at = CASE
          WHEN app_rate_limits.reset_at <= NOW()
            THEN NOW() + make_interval(secs => ${windowSeconds})
          ELSE app_rate_limits.reset_at
        END,
        updated_at = NOW()
      RETURNING
        count,
        GREATEST(0, CEIL(EXTRACT(EPOCH FROM (reset_at - NOW()))))::INT AS resetIn
    `;

    const current = Number(rows[0]?.count || 0);
    const resetIn = Math.max(0, Number(rows[0]?.resetin || 0));
    const remaining = Math.max(0, maxRequests - current);
    const allowed = current <= maxRequests;

    return { allowed, remaining, resetIn };
  } catch (error) {
    console.error(`[Cache] Rate limit error for ${identifier}:`, error);
    // Fail-open for availability if database operation fails unexpectedly.
    return { allowed: true, remaining: maxRequests, resetIn: 0 };
  }
}

// ============================================
// Health Check
// ============================================

/**
 * Check if persistent cache store is healthy
 */
export async function redisHealthCheck(): Promise<boolean> {
  try {
    await ensureSchema();
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    console.error("[Cache] Health check failed:", error);
    return false;
  }
}

/**
 * Backward-compatible helper; Redis client no longer exists.
 */
export function getRedisClient(): null {
  return null;
}

// ============================================
// Presence Tracking
// ============================================

const PRESENCE_TTL = 35; // 35 seconds TTL - user must heartbeat every 30s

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
  try {
    await ensureSchema();

    await prisma.$executeRaw`
      INSERT INTO app_presence (user_id, company_id, expires_at, updated_at)
      VALUES (${userId}, ${companyId}, NOW() + make_interval(secs => ${PRESENCE_TTL}), NOW())
      ON CONFLICT (user_id)
      DO UPDATE SET
        company_id = EXCLUDED.company_id,
        expires_at = EXCLUDED.expires_at,
        updated_at = NOW()
    `;

    return true;
  } catch (error) {
    console.error(`[Cache] Error updating presence for ${userId}:`, error);
    return false;
  }
}

/**
 * Check if a user is online
 * @param userId - User ID
 * @returns true if user is online
 */
export async function isUserOnline(userId: string): Promise<boolean> {
  try {
    await ensureSchema();

    const rows = await prisma.$queryRaw<Array<{ online: boolean }>>`
      SELECT EXISTS (
        SELECT 1
        FROM app_presence
        WHERE user_id = ${userId}
          AND expires_at > NOW()
      ) AS online
    `;

    return Boolean(rows[0]?.online);
  } catch (error) {
    console.error(`[Cache] Error checking presence for ${userId}:`, error);
    return false;
  }
}

/**
 * Get all online users for a company
 * @param companyId - Company ID
 * @returns Array of online user IDs
 */
export async function getOnlineUsers(companyId: string): Promise<string[]> {
  try {
    await ensureSchema();

    const rows = await prisma.$queryRaw<Array<{ user_id: string }>>`
      SELECT user_id
      FROM app_presence
      WHERE company_id = ${companyId}
        AND expires_at > NOW()
      ORDER BY updated_at DESC
    `;

    return rows.map((row) => row.user_id);
  } catch (error) {
    console.error(`[Cache] Error getting online users for company ${companyId}:`, error);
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
  try {
    await ensureSchema();

    await prisma.$executeRaw`
      DELETE FROM app_presence
      WHERE user_id = ${userId}
        AND company_id = ${companyId}
    `;

    return true;
  } catch (error) {
    console.error(`[Cache] Error removing presence for ${userId}:`, error);
    return false;
  }
}
