import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";

/**
 * Simple in-memory rate limiting store
 * In production, use Redis for distributed rate limiting
 */
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

// Clean up expired entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of rateLimitStore.entries()) {
    if (value.resetTime < now) {
      rateLimitStore.delete(key);
    }
  }
}, 60000); // Every minute

/**
 * Rate limit configuration
 */
export interface RateLimitConfig {
  /** Maximum number of requests allowed in the window */
  limit: number;
  /** Time window in seconds */
  windowSeconds: number;
  /** Custom key generator (default: IP + route) */
  keyGenerator?: (ctx: ExecutionContext) => string;
  /** Skip rate limiting for certain conditions */
  skipIf?: (ctx: ExecutionContext) => boolean;
}

/**
 * Rate limit decorator metadata key
 */
export const RATE_LIMIT_KEY = "rate_limit";

/**
 * Rate Limit Decorator
 *
 * Apply rate limiting to routes:
 * @RateLimit({ limit: 10, windowSeconds: 60 })
 */
export function RateLimit(config: RateLimitConfig) {
  return (
    target: object,
    propertyKey?: string | symbol,
    descriptor?: TypedPropertyDescriptor<unknown>
  ) => {
    if (descriptor) {
      Reflect.defineMetadata(RATE_LIMIT_KEY, config, descriptor.value as object);
    } else {
      Reflect.defineMetadata(RATE_LIMIT_KEY, config, target);
    }
  };
}

/**
 * Throttle Guard
 *
 * Enterprise-grade rate limiting with:
 * - Per-route configuration
 * - IP-based limiting
 * - User-based limiting (when authenticated)
 * - Informative error responses
 * - Rate limit headers
 */
@Injectable()
export class ThrottleGuard implements CanActivate {
  private readonly logger = new Logger(ThrottleGuard.name);

  constructor(private reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();

    // Get rate limit config from decorator
    const config = this.reflector.get<RateLimitConfig>(
      RATE_LIMIT_KEY,
      context.getHandler()
    );

    // If no rate limit configured, use default
    const finalConfig: RateLimitConfig = config || {
      limit: 100,
      windowSeconds: 60,
    };

    // Check if should skip
    if (finalConfig.skipIf && finalConfig.skipIf(context)) {
      return true;
    }

    // Generate rate limit key
    const key = this.generateKey(context, finalConfig);

    // Check rate limit
    const { allowed, remaining, resetTime } = this.checkRateLimit(
      key,
      finalConfig.limit,
      finalConfig.windowSeconds
    );

    // Set rate limit headers
    response.setHeader("X-RateLimit-Limit", finalConfig.limit);
    response.setHeader("X-RateLimit-Remaining", Math.max(0, remaining));
    response.setHeader(
      "X-RateLimit-Reset",
      Math.ceil(resetTime / 1000)
    );

    if (!allowed) {
      const retryAfter = Math.ceil((resetTime - Date.now()) / 1000);
      response.setHeader("Retry-After", retryAfter);

      this.logger.warn(`Rate limit exceeded for key: ${key}`);

      throw new HttpException(
        {
          success: false,
          code: "RATE_LIMIT_EXCEEDED",
          message: "Too many requests",
          userMessage: `You've made too many requests. Please try again in ${retryAfter} seconds.`,
          retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    return true;
  }

  private generateKey(
    context: ExecutionContext,
    config: RateLimitConfig
  ): string {
    if (config.keyGenerator) {
      return config.keyGenerator(context);
    }

    const request = context.switchToHttp().getRequest();
    const ip = this.getClientIp(request);
    const route = request.route?.path || request.url;
    const method = request.method;

    // Include user ID if authenticated
    const userId = request.user?.id || "anonymous";

    return `${ip}:${userId}:${method}:${route}`;
  }

  private getClientIp(request: { headers: Record<string, string>; ip?: string; connection?: { remoteAddress?: string } }): string {
    // Check various headers for the real IP (behind proxies)
    return (
      request.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      request.headers["x-real-ip"] ||
      request.ip ||
      request.connection?.remoteAddress ||
      "unknown"
    );
  }

  private checkRateLimit(
    key: string,
    limit: number,
    windowSeconds: number
  ): { allowed: boolean; remaining: number; resetTime: number } {
    const now = Date.now();
    const windowMs = windowSeconds * 1000;

    let entry = rateLimitStore.get(key);

    // Create new entry if doesn't exist or window has expired
    if (!entry || entry.resetTime < now) {
      entry = {
        count: 0,
        resetTime: now + windowMs,
      };
      rateLimitStore.set(key, entry);
    }

    // Increment count
    entry.count++;

    const remaining = limit - entry.count;
    const allowed = entry.count <= limit;

    return {
      allowed,
      remaining,
      resetTime: entry.resetTime,
    };
  }
}

/**
 * Preset rate limit configurations
 */
export const RateLimitPresets = {
  /** Strict: 5 requests per 15 minutes (for auth endpoints) */
  STRICT: { limit: 5, windowSeconds: 900 },

  /** Standard: 30 requests per minute */
  STANDARD: { limit: 30, windowSeconds: 60 },

  /** Relaxed: 100 requests per minute */
  RELAXED: { limit: 100, windowSeconds: 60 },

  /** Burst: 10 requests per second (for real-time features) */
  BURST: { limit: 10, windowSeconds: 1 },

  /** Heavy: 5 requests per minute (for expensive operations like AI) */
  HEAVY: { limit: 5, windowSeconds: 60 },
};
