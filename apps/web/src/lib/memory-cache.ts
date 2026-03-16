/**
 * In-Memory Cache with TTL
 *
 * Fast local cache layer that sits above Redis.
 * Provides near-instant reads (~0ms) for cached data.
 * Used as L1 cache when Redis (Upstash) is slow or unavailable.
 */

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();
const MAX_ENTRIES = 500;

function evictExpired() {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (entry.expiresAt <= now) {
      store.delete(key);
    }
  }
}

// Periodic cleanup every 60 seconds
let cleanupInterval: ReturnType<typeof setInterval> | null = null;
if (typeof setInterval !== "undefined" && !cleanupInterval) {
  cleanupInterval = setInterval(evictExpired, 60_000);
  // Allow process to exit even if interval is running
  if (cleanupInterval && typeof cleanupInterval === "object" && "unref" in cleanupInterval) {
    cleanupInterval.unref();
  }
}

export function memGet<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }
  return entry.data as T;
}

export function memSet<T>(key: string, data: T, ttlSeconds: number): void {
  // Evict oldest entries if at capacity
  if (store.size >= MAX_ENTRIES) {
    const firstKey = store.keys().next().value;
    if (firstKey) store.delete(firstKey);
  }
  store.set(key, {
    data,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

export function memDelete(...patterns: string[]): void {
  for (const pattern of patterns) {
    if (pattern.includes("*")) {
      const prefix = pattern.replace(/\*/g, "");
      for (const key of store.keys()) {
        if (key.startsWith(prefix)) store.delete(key);
      }
    } else {
      store.delete(pattern);
    }
  }
}
