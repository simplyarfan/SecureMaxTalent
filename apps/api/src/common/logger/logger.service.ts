/**
 * NestJS Pino Logger Service
 *
 * Custom LoggerService implementation that wraps Pino
 * This allows existing NestJS Logger calls to work seamlessly with structured logging
 */

import { Injectable, LoggerService as NestLoggerService, Scope } from '@nestjs/common';
import pino, { Logger as PinoLoggerType } from 'pino';
import { nanoid } from 'nanoid';

// Logger configuration
const isProduction = process.env.NODE_ENV === 'production';
const logLevel = process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug');

const pinoOptions = {
  level: logLevel,
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level: (label: string) => ({ level: label }),
  },
  redact: {
    paths: [
      'password',
      'passwordHash',
      '*.password',
      '*.passwordHash',
      'headers.authorization',
      'body.password',
      'body.token',
    ],
    censor: '[REDACTED]',
  },
};

/**
 * Simple Logger class for use throughout the API
 */
export class Logger {
  private pino: PinoLoggerType;
  private context: Record<string, unknown>;

  constructor(context: Record<string, unknown> = {}) {
    this.pino = isProduction
      ? pino(pinoOptions)
      : pino({
          ...pinoOptions,
          transport: {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'HH:MM:ss.l',
              ignore: 'pid,hostname',
            },
          },
        });
    this.context = context;
  }

  child(additionalContext: Record<string, unknown>): Logger {
    const logger = new Logger({ ...this.context, ...additionalContext });
    return logger;
  }

  forRequest(requestId?: string): Logger {
    return this.child({ requestId: requestId || nanoid(12) });
  }

  forUser(userId: string, companyId?: string): Logger {
    return this.child({ userId, companyId });
  }

  forService(service: string): Logger {
    return this.child({ service });
  }

  trace(message: string, data?: Record<string, unknown>): void {
    this.pino.trace({ ...this.context, ...data }, message);
  }

  debug(message: string, data?: Record<string, unknown>): void {
    this.pino.debug({ ...this.context, ...data }, message);
  }

  info(message: string, data?: Record<string, unknown>): void {
    this.pino.info({ ...this.context, ...data }, message);
  }

  warn(message: string, data?: Record<string, unknown>): void {
    this.pino.warn({ ...this.context, ...data }, message);
  }

  error(message: string, error?: Error | Record<string, unknown>, additionalData?: Record<string, unknown>): void {
    if (error instanceof Error) {
      this.pino.error({ ...this.context, ...additionalData, err: error }, message);
    } else {
      this.pino.error({ ...this.context, ...error, ...additionalData }, message);
    }
  }

  httpRequest(data: Record<string, unknown>): void {
    this.info('Incoming request', data);
  }

  httpResponse(data: Record<string, unknown>): void {
    const level = data.statusCode && (data.statusCode as number) >= 400 ? 'warn' : 'info';
    this[level]('Request completed', data);
  }
}

/** Create a logger for a specific service */
export function createLogger(service: string): Logger {
  return new Logger({ service });
}

/** Generate a unique request ID */
export function generateRequestId(): string {
  return nanoid(12);
}

/** Create HTTP log context from request */
export function createHttpLogContext(
  req: { method: string; url: string; path?: string; headers?: Record<string, string | undefined> },
  requestId: string
): Record<string, unknown> {
  return {
    requestId,
    method: req.method,
    path: req.path || req.url,
    ipAddress: req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'],
    userAgent: req.headers?.['user-agent'],
  };
}

@Injectable({ scope: Scope.TRANSIENT })
export class PinoLoggerService implements NestLoggerService {
  private logger: Logger;
  private context?: string;

  constructor() {
    this.logger = new Logger();
  }

  /**
   * Set the context for this logger instance
   */
  setContext(context: string): void {
    this.context = context;
    this.logger = createLogger(context);
  }

  /**
   * Log an informational message
   */
  log(message: string, context?: string): void {
    const ctx = context || this.context;
    if (ctx) {
      this.logger.info(message, { service: ctx });
    } else {
      this.logger.info(message);
    }
  }

  /**
   * Log an error message
   */
  error(message: string, trace?: string, context?: string): void {
    const ctx = context || this.context;
    if (trace) {
      const error = new Error(message);
      error.stack = trace;
      this.logger.error(message, error, { service: ctx });
    } else {
      this.logger.error(message, { service: ctx });
    }
  }

  /**
   * Log a warning message
   */
  warn(message: string, context?: string): void {
    const ctx = context || this.context;
    this.logger.warn(message, { service: ctx });
  }

  /**
   * Log a debug message
   */
  debug(message: string, context?: string): void {
    const ctx = context || this.context;
    this.logger.debug(message, { service: ctx });
  }

  /**
   * Log a verbose message
   */
  verbose(message: string, context?: string): void {
    const ctx = context || this.context;
    this.logger.trace(message, { service: ctx });
  }

  /**
   * Get the underlying Pino logger instance for advanced usage
   */
  getLogger(): Logger {
    return this.logger;
  }

  /**
   * Create a child logger with additional context
   */
  child(additionalContext: Record<string, unknown>): Logger {
    return this.logger.child(additionalContext);
  }

  /**
   * Create a logger for a specific request
   */
  forRequest(requestId: string): Logger {
    return this.logger.forRequest(requestId);
  }

  /**
   * Create a logger for a specific user
   */
  forUser(userId: string, companyId?: string): Logger {
    return this.logger.forUser(userId, companyId);
  }
}
