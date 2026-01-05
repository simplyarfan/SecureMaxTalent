import { Injectable, ExecutionContext, Logger } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerException } from '@nestjs/throttler';
import { Request } from 'express';

/**
 * Authenticated request with user context
 */
interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
    companyId: string;
  };
}

/**
 * Custom Throttler Guard
 *
 * Enterprise-grade rate limiting with:
 * - IP-based limiting for unauthenticated routes (auth endpoints)
 * - User-based limiting for authenticated routes (requires userId)
 * - Comprehensive logging of rate limit violations
 * - Support for proxy headers (X-Forwarded-For, X-Real-IP, etc.)
 *
 * @extends ThrottlerGuard from @nestjs/throttler
 */
@Injectable()
export class CustomThrottlerGuard extends ThrottlerGuard {
  private readonly logger = new Logger(CustomThrottlerGuard.name);

  /**
   * Generate rate limit key based on authentication status
   *
   * For unauthenticated requests (auth endpoints):
   * - Uses IP address as the key
   * - Prevents brute force and enumeration attacks
   *
   * For authenticated requests:
   * - Uses userId as the key
   * - Provides fair per-user rate limiting
   *
   * @param context - Execution context
   * @returns Rate limit key (IP or userId)
   */
  protected async getTracker(context: ExecutionContext): Promise<string> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    // For authenticated requests, use userId
    if (request.user?.id) {
      return `user:${request.user.id}`;
    }

    // For unauthenticated requests, use IP address
    const ip = this.getClientIp(request);
    return `ip:${ip}`;
  }

  /**
   * Extract client IP address from request
   * Handles various proxy configurations and load balancers
   *
   * @param request - HTTP request
   * @returns Client IP address
   */
  private getClientIp(request: AuthenticatedRequest): string {
    // Check various headers for the real IP (in order of preference)
    const forwardedFor = request.headers['x-forwarded-for'];
    if (forwardedFor) {
      // x-forwarded-for can contain multiple IPs, take the first one (client IP)
      const ips = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;
      const firstIp = ips.split(',')[0].trim();
      return firstIp || '127.0.0.1';
    }

    const realIp = request.headers['x-real-ip'];
    if (realIp) {
      return Array.isArray(realIp) ? realIp[0] : realIp;
    }

    const cfConnectingIp = request.headers['cf-connecting-ip']; // Cloudflare
    if (cfConnectingIp) {
      return Array.isArray(cfConnectingIp) ? cfConnectingIp[0] : cfConnectingIp;
    }

    // Fallback to request IP
    return request.ip || request.socket?.remoteAddress || '127.0.0.1';
  }

  /**
   * Override throwThrottlingException to provide custom error messages
   * and comprehensive logging
   *
   * @param context - Execution context
   */
  protected async throwThrottlingException(context: ExecutionContext): Promise<void> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const tracker = await this.getTracker(context);
    const route = request.route?.path || request.url;
    const method = request.method;

    // Log rate limit violation
    this.logger.warn(
      `Rate limit exceeded - Tracker: ${tracker}, Route: ${method} ${route}, IP: ${this.getClientIp(request)}`
    );

    // Throw with custom message
    throw new ThrottlerException(
      'Too many requests. Please try again later.'
    );
  }
}
