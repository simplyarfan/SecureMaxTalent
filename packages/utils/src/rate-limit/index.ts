/**
 * Shared Rate Limiting
 *
 * Provides in-memory rate limiting for Next.js API routes.
 * For distributed rate limiting across serverless instances, use Redis-based
 * rate limiting from @apex-talent/utils/cache instead.
 *
 * @module @apex-talent/utils/rate-limit
 */

// ============================================
// Types
// ============================================

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

export interface RateLimitConfig {
  /** Maximum number of requests allowed in the window */
  limit: number;
  /** Time window in milliseconds */
  windowMs: number;
}

export interface RateLimitResult {
  /** Whether the request is allowed */
  success: boolean;
  /** Remaining requests in current window */
  remaining: number;
  /** Unix timestamp when the window resets */
  resetTime: number;
}

// ============================================
// In-Memory Store
// ============================================

const rateLimitStore = new Map<string, RateLimitEntry>();

// Clean up expired entries every minute
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of rateLimitStore.entries()) {
      if (now > entry.resetTime) {
        rateLimitStore.delete(key);
      }
    }
  }, 60000);
}

// ============================================
// Core Rate Limiting
// ============================================

/**
 * Check if a request should be rate limited
 *
 * @param identifier - Unique identifier for the client (e.g., IP:endpoint)
 * @param config - Rate limit configuration
 * @returns Rate limit result with success status and metadata
 *
 * @example
 * const result = checkRateLimit(`${ip}:login`, RATE_LIMIT_PRESETS.auth);
 * if (!result.success) {
 *   return Response.json({ error: 'Too many requests' }, { status: 429 });
 * }
 */
export function checkRateLimit(
  identifier: string,
  config: RateLimitConfig
): RateLimitResult {
  const now = Date.now();
  const entry = rateLimitStore.get(identifier);

  // Clean up if store is getting too large (memory protection)
  if (rateLimitStore.size > 10000) {
    for (const [k, v] of rateLimitStore.entries()) {
      if (v.resetTime < now) {
        rateLimitStore.delete(k);
      }
    }
  }

  // If no entry exists or the window has expired, create a new entry
  if (!entry || now > entry.resetTime) {
    const newEntry: RateLimitEntry = {
      count: 1,
      resetTime: now + config.windowMs,
    };
    rateLimitStore.set(identifier, newEntry);
    return {
      success: true,
      remaining: config.limit - 1,
      resetTime: newEntry.resetTime,
    };
  }

  // Check if limit exceeded BEFORE incrementing
  if (entry.count >= config.limit) {
    return {
      success: false,
      remaining: 0,
      resetTime: entry.resetTime,
    };
  }

  // Within the window and under limit - increment the count
  entry.count++;
  rateLimitStore.set(identifier, entry);

  return {
    success: true,
    remaining: config.limit - entry.count,
    resetTime: entry.resetTime,
  };
}

/**
 * Reset rate limit for a specific identifier
 * Useful for clearing limits after successful actions (e.g., login)
 */
export function resetRateLimit(identifier: string): void {
  rateLimitStore.delete(identifier);
}

/**
 * Get current rate limit status without incrementing
 */
export function getRateLimitStatus(
  identifier: string,
  config: RateLimitConfig
): RateLimitResult {
  const now = Date.now();
  const entry = rateLimitStore.get(identifier);

  if (!entry || now > entry.resetTime) {
    return {
      success: true,
      remaining: config.limit,
      resetTime: now + config.windowMs,
    };
  }

  return {
    success: entry.count < config.limit,
    remaining: Math.max(0, config.limit - entry.count),
    resetTime: entry.resetTime,
  };
}

// ============================================
// Preset Configurations
// ============================================

/**
 * Pre-configured rate limit settings for common use cases
 */
export const RATE_LIMIT_PRESETS = {
  /**
   * Authentication endpoints - very strict
   * 5 attempts per 15 minutes
   */
  auth: {
    limit: 5,
    windowMs: 15 * 60 * 1000,
  },

  /**
   * Password reset - extremely strict
   * 3 attempts per hour
   */
  passwordReset: {
    limit: 3,
    windowMs: 60 * 60 * 1000,
  },

  /**
   * Email verification resend
   * 3 attempts per 10 minutes
   */
  emailVerification: {
    limit: 3,
    windowMs: 10 * 60 * 1000,
  },

  /**
   * Standard API endpoints
   * 100 requests per minute
   */
  api: {
    limit: 100,
    windowMs: 60 * 1000,
  },

  /**
   * Heavy operations (file upload, AI processing)
   * 10 requests per minute
   */
  heavy: {
    limit: 10,
    windowMs: 60 * 1000,
  },

  /**
   * Public/anonymous endpoints
   * 30 requests per minute
   */
  public: {
    limit: 30,
    windowMs: 60 * 1000,
  },
} as const;

// ============================================
// Request Utilities
// ============================================

/**
 * Extract client IP from request headers
 * Handles proxies, load balancers, and CDNs
 *
 * @param request - Incoming request object
 * @returns Client IP address or fallback value
 */
export function getClientIP(request: Request): string {
  // Check various headers for the real IP (in order of preference)
  const headers = [
    "cf-connecting-ip",      // Cloudflare
    "x-real-ip",             // Nginx
    "x-forwarded-for",       // Standard proxy header
    "x-client-ip",           // Apache
    "true-client-ip",        // Akamai
  ];

  for (const header of headers) {
    const value = request.headers.get(header);
    if (value) {
      // x-forwarded-for can contain multiple IPs, take the first one
      const firstIp = value.split(",")[0];
      return firstIp ? firstIp.trim() : value.trim();
    }
  }

  // Fallback - in serverless environments, this might not be available
  return "127.0.0.1";
}

/**
 * Create a rate limit identifier combining IP and endpoint
 *
 * @param request - Incoming request
 * @param endpoint - Endpoint name (e.g., "login", "register")
 * @returns Combined identifier string
 */
export function createRateLimitKey(request: Request, endpoint: string): string {
  const ip = getClientIP(request);
  return `${ip}:${endpoint}`;
}

/**
 * Helper to create rate limit response headers
 */
export function createRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(result.remaining + (result.success ? 1 : 0)),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetTime / 1000)),
    ...(result.success ? {} : { "Retry-After": String(Math.ceil((result.resetTime - Date.now()) / 1000)) }),
  };
}
