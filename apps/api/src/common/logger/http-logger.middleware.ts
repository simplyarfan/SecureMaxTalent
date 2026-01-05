/**
 * HTTP Request/Response Logging Middleware
 *
 * Features:
 * - Request correlation IDs
 * - Request timing
 * - Structured logging of HTTP events
 * - User context propagation
 * - IP and user agent tracking
 */

import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { generateRequestId, createHttpLogContext, Logger } from './logger.service';

// Extend Express Request to include our custom properties
declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      logger?: Logger;
      startTime?: number;
    }
  }
}

@Injectable()
export class HttpLoggerMiddleware implements NestMiddleware {
  private logger = new Logger({ service: 'HTTP' });

  use(req: Request, res: Response, next: NextFunction): void {
    // Generate or extract request ID
    const requestId = (req.headers['x-request-id'] as string) || generateRequestId();

    // Create request-scoped logger
    const requestLogger = this.logger.forRequest(requestId);

    // Attach to request for use in controllers/services
    req.requestId = requestId;
    req.logger = requestLogger;
    req.startTime = Date.now();

    // Set response header with request ID
    res.setHeader('X-Request-Id', requestId);

    // Log incoming request
    const xForwardedFor = req.headers['x-forwarded-for'];
    const ipAddress = req.ip || (Array.isArray(xForwardedFor) ? xForwardedFor[0] : xForwardedFor) || req.socket.remoteAddress;

    const logContext = {
      requestId,
      method: req.method,
      path: req.path || req.url,
      ipAddress,
      userAgent: req.headers['user-agent'],
    };
    requestLogger.httpRequest(logContext);

    // Capture response finish event
    const cleanup = () => {
      const responseTime = Date.now() - (req.startTime || Date.now());

      // Log response
      requestLogger.httpResponse({
        ...logContext,
        statusCode: res.statusCode,
        responseTime,
      });

      // Remove listeners to prevent memory leaks
      res.removeListener('finish', cleanup);
      res.removeListener('close', cleanup);
      res.removeListener('error', cleanup);
    };

    // Attach response listeners
    res.on('finish', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);

    next();
  }
}

/**
 * Skip logging for specific paths (health checks, metrics, etc.)
 */
export function shouldSkipLogging(path: string): boolean {
  const skipPaths = [
    '/api/v1/health',
    '/health',
    '/metrics',
    '/favicon.ico',
  ];

  return skipPaths.some(skipPath => path === skipPath || path.startsWith(skipPath));
}

/**
 * Conditional HTTP Logger Middleware
 * Skips logging for health checks and other non-essential endpoints
 */
@Injectable()
export class ConditionalHttpLoggerMiddleware implements NestMiddleware {
  private httpLogger = new HttpLoggerMiddleware();

  use(req: Request, res: Response, next: NextFunction): void {
    if (shouldSkipLogging(req.path)) {
      // Still attach request ID for tracing, but skip detailed logging
      const requestId = (req.headers['x-request-id'] as string) || generateRequestId();
      req.requestId = requestId;
      res.setHeader('X-Request-Id', requestId);
      next();
    } else {
      this.httpLogger.use(req, res, next);
    }
  }
}
