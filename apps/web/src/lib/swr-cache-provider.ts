/**
 * Persistent SWR Cache Provider
 *
 * Stores SWR cache in localStorage so data survives page refreshes
 * and browser restarts. On next visit, cached data is shown instantly
 * while SWR revalidates from the server in the background.
 *
 * Flow: localStorage (instant) → show cached UI → fetch fresh data → update UI
 */

const CACHE_KEY = "smt-swr-cache";
// Use Next.js build ID so cache auto-clears on every deployment.
// Falls back to a static version for local dev.
const CACHE_VERSION =
  process.env.NEXT_PUBLIC_BUILD_ID || process.env.BUILD_ID || "dev-1";
const MAX_AGE_MS = 4 * 60 * 60 * 1000; // Discard cache older than 4 hours

// Keys that should NOT be persisted (auth, presence, etc.)
const SKIP_PERSIST_PATTERNS = [
  "/api/auth/",
  "/api/presence/",
];

function shouldPersist(key: string): boolean {
  return !SKIP_PERSIST_PATTERNS.some((pattern) => key.includes(pattern));
}

// Debounced save to avoid thrashing localStorage on rapid updates
let saveTimeout: ReturnType<typeof setTimeout> | null = null;
let mapRef: Map<string, State<unknown, unknown>> | null = null;

function scheduleSave() {
  if (saveTimeout) return; // Already scheduled
  saveTimeout = setTimeout(() => {
    saveTimeout = null;
    doSave();
  }, 500); // Save within 500ms of last write
}

function doSave() {
  if (!mapRef) return;
  try {
    const entries: [string, State<unknown, unknown>][] = [];
    for (const [key, value] of mapRef.entries()) {
      if (typeof key === "string" && shouldPersist(key)) {
        entries.push([key, value]);
      }
    }
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ v: CACHE_VERSION, t: Date.now(), d: entries })
    );
  } catch {
    // localStorage full or unavailable - silently fail
  }
}

export function persistentCacheProvider(): Cache<unknown> {
  let map: Map<string, State<unknown, unknown>>;

  // Restore cache from localStorage
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed.v === CACHE_VERSION &&
        Date.now() - parsed.t < MAX_AGE_MS
      ) {
        map = new Map(parsed.d as [string, State<unknown, unknown>][]);
      } else {
        map = new Map();
        localStorage.removeItem(CACHE_KEY);
      }
    } else {
      map = new Map();
    }
  } catch {
    map = new Map();
  }

  // Keep a reference for the save function
  mapRef = map;

  // Override set to trigger auto-save on every write
  const originalSet = map.set.bind(map);
  map.set = (key: string, value: State<unknown, unknown>) => {
    const result = originalSet(key, value);
    // Schedule save on every SWR cache write
    if (typeof key === "string" && shouldPersist(key)) {
      scheduleSave();
    }
    return result;
  };

  // Also save on page unload as a safety net
  if (typeof window !== "undefined") {
    window.addEventListener("beforeunload", doSave);
  }

  return map;
}
import type { Cache, State } from "swr";
