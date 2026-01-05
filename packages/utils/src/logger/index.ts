/**
 * Enterprise Logging System
 *
 * Features:
 * - Structured JSON logging with Pino
 * - Request correlation IDs
 * - Sensitive data redaction
 * - Multiple log levels
 * - Context propagation
 * - Performance tracking
 * - Error serialization
 */

import pino, { type Logger as PinoLogger, type LoggerOptions } from 'pino';
import { nanoid } from 'nanoid';
import { type AppError, isAppError } from '../errors';

// ============================================
// Types
// ============================================

export interface LogContext {
  /** Request correlation ID */
  requestId?: string;
  /** User ID if authenticated */
  userId?: string;
  /** Company ID if authenticated */
  companyId?: string;
  /** Service/module name */
  service?: string;
  /** Operation being performed */
  operation?: string;
  /** Duration in milliseconds */
  durationMs?: number;
  /** Additional metadata */
  [key: string]: unknown;
}

export interface RequestLogContext extends LogContext {
  method?: string;
  path?: string;
  statusCode?: number;
  ipAddress?: string;
  userAgent?: string;
  responseTime?: number;
}

export interface ErrorLogContext extends LogContext {
  errorId?: string;
  errorCode?: string;
  httpStatus?: number;
  stack?: string;
}

// ============================================
// Sensitive Data Redaction
// ============================================

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'resetToken',
  'apiKey',
  'secret',
  'authorization',
  'cookie',
  'microsoftAccessToken',
  'microsoftRefreshToken',
  'emailVerifyToken',
  'verificationToken',
  'creditCard',
  'ssn',
  'socialSecurityNumber',
]);

const REDACTED = '[REDACTED]';

/**
 * Recursively redact sensitive fields from an object
 */
function redactSensitive(obj: unknown, depth = 0): unknown {
  if (depth > 10) return obj; // Prevent infinite recursion

  if (obj === null || obj === undefined) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => redactSensitive(item, depth + 1));
  }

  if (typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      const lowerKey = key.toLowerCase();
      if (SENSITIVE_KEYS.has(lowerKey) || lowerKey.includes('password') || lowerKey.includes('secret')) {
        result[key] = REDACTED;
      } else if (typeof value === 'string' && (
        lowerKey.includes('token') ||
        lowerKey.includes('key') ||
        lowerKey.includes('auth')
      ) && value.length > 20) {
        // Likely a token - redact but show first/last chars
        result[key] = `${value.slice(0, 4)}...${value.slice(-4)}`;
      } else {
        result[key] = redactSensitive(value, depth + 1);
      }
    }
    return result;
  }

  return obj;
}

// ============================================
// Pino Configuration
// ============================================

const isProduction = process.env.NODE_ENV === 'production';
const logLevel = process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug');

const pinoOptions: LoggerOptions = {
  level: logLevel,
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level: (label) => ({ level: label }),
    bindings: (bindings) => ({
      pid: bindings.pid,
      host: bindings.hostname,
      env: process.env.NODE_ENV || 'development',
    }),
  },
  redact: {
    paths: [
      'password',
      'passwordHash',
      '*.password',
      '*.passwordHash',
      'headers.authorization',
      'headers.cookie',
      'body.password',
      'body.token',
      'req.headers.authorization',
      'req.headers.cookie',
    ],
    censor: REDACTED,
  },
  serializers: {
    err: (err: Error | AppError) => {
      if (isAppError(err)) {
        return {
          type: err.constructor.name,
          id: err.id,
          code: err.code,
          message: err.message,
          httpStatus: err.httpStatus,
          context: redactSensitive(err.context),
          stack: err.stack,
        };
      }
      return {
        type: err.constructor.name,
        message: err.message,
        stack: err.stack,
      };
    },
    req: (req: Record<string, unknown>) => ({
      method: req.method,
      url: req.url,
      path: req.path,
      query: redactSensitive(req.query),
      headers: {
        'user-agent': (req.headers as Record<string, unknown>)?.['user-agent'],
        'content-type': (req.headers as Record<string, unknown>)?.['content-type'],
        host: (req.headers as Record<string, unknown>)?.host,
      },
    }),
    res: (res: Record<string, unknown>) => ({
      statusCode: res.statusCode,
    }),
  },
};

// Use pretty printing in development
const transport = isProduction
  ? undefined
  : {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'HH:MM:ss.l',
        ignore: 'pid,hostname',
        messageFormat: '{service} | {msg}',
      },
    };

// ============================================
// Logger Class
// ============================================

/**
 * Enterprise Logger with context propagation
 */
export class Logger {
  private pino: PinoLogger;
  private context: LogContext;

  constructor(context: LogContext = {}) {
    this.pino = transport
      ? pino(pinoOptions, pino.transport(transport))
      : pino(pinoOptions);
    this.context = context;
  }

  /**
   * Create a child logger with additional context
   */
  child(additionalContext: LogContext): Logger {
    const logger = new Logger({ ...this.context, ...additionalContext });
    return logger;
  }

  /**
   * Create a child logger for a specific request
   */
  forRequest(requestId?: string): Logger {
    return this.child({
      requestId: requestId || nanoid(12),
    });
  }

  /**
   * Create a child logger for a specific user
   */
  forUser(userId: string, companyId?: string): Logger {
    return this.child({ userId, companyId });
  }

  /**
   * Create a child logger for a specific service/module
   */
  forService(service: string): Logger {
    return this.child({ service });
  }

  private log(level: string, message: string, data?: LogContext | Error): void {
    const logData = this.buildLogData(data);
    const logFn = (this.pino as unknown as Record<string, (obj: unknown, msg: string) => void>)[level];
    if (logFn) {
      logFn.call(this.pino, logData, message);
    }
  }

  private buildLogData(data?: LogContext | Error): LogContext {
    if (!data) {
      return { ...this.context };
    }

    if (data instanceof Error) {
      return {
        ...this.context,
        err: data,
      };
    }

    return {
      ...this.context,
      ...redactSensitive(data) as LogContext,
    };
  }

  // ============================================
  // Log Level Methods
  // ============================================

  trace(message: string, data?: LogContext): void {
    this.log('trace', message, data);
  }

  debug(message: string, data?: LogContext): void {
    this.log('debug', message, data);
  }

  info(message: string, data?: LogContext): void {
    this.log('info', message, data);
  }

  warn(message: string, data?: LogContext | Error): void {
    this.log('warn', message, data);
  }

  error(message: string, error?: Error | LogContext, additionalData?: LogContext): void {
    if (error instanceof Error) {
      this.pino.error(
        {
          ...this.context,
          ...additionalData,
          err: error,
        },
        message
      );
    } else {
      this.pino.error({ ...this.context, ...error }, message);
    }
  }

  fatal(message: string, error?: Error, additionalData?: LogContext): void {
    this.pino.fatal(
      {
        ...this.context,
        ...additionalData,
        err: error,
      },
      message
    );
  }

  // ============================================
  // Specialized Logging Methods
  // ============================================

  /**
   * Log HTTP request start
   */
  httpRequest(req: RequestLogContext): void {
    this.info('Incoming request', {
      method: req.method,
      path: req.path,
      ipAddress: req.ipAddress,
      userAgent: req.userAgent,
    });
  }

  /**
   * Log HTTP response
   */
  httpResponse(req: RequestLogContext): void {
    const level = req.statusCode && req.statusCode >= 400 ? 'warn' : 'info';
    this[level]('Request completed', {
      method: req.method,
      path: req.path,
      statusCode: req.statusCode,
      responseTime: req.responseTime,
    });
  }

  /**
   * Log database query
   */
  dbQuery(operation: string, model: string, durationMs: number, data?: LogContext): void {
    this.debug(`DB ${operation} on ${model}`, {
      operation,
      model,
      durationMs,
      ...data,
    });
  }

  /**
   * Log external service call
   */
  externalCall(service: string, operation: string, durationMs: number, success: boolean, data?: LogContext): void {
    const level = success ? 'info' : 'warn';
    this[level](`External call to ${service}`, {
      service,
      operation,
      durationMs,
      success,
      ...data,
    });
  }

  /**
   * Log authentication event
   */
  authEvent(event: 'login' | 'logout' | 'register' | 'password_reset' | 'token_refresh', success: boolean, data?: LogContext): void {
    const level = success ? 'info' : 'warn';
    this[level](`Auth event: ${event}`, {
      authEvent: event,
      success,
      ...data,
    });
  }

  /**
   * Log business event
   */
  businessEvent(event: string, data?: LogContext): void {
    this.info(`Business event: ${event}`, {
      businessEvent: event,
      ...data,
    });
  }

  /**
   * Log security event
   */
  securityEvent(event: string, severity: 'low' | 'medium' | 'high' | 'critical', data?: LogContext): void {
    const level = severity === 'critical' || severity === 'high' ? 'error' : 'warn';
    this[level](`Security event: ${event}`, {
      securityEvent: event,
      severity,
      ...data,
    });
  }

  /**
   * Log performance metric
   */
  performance(operation: string, durationMs: number, data?: LogContext): void {
    const level = durationMs > 5000 ? 'warn' : durationMs > 1000 ? 'info' : 'debug';
    this[level](`Performance: ${operation}`, {
      operation,
      durationMs,
      slow: durationMs > 1000,
      ...data,
    });
  }

  // ============================================
  // Utility Methods
  // ============================================

  /**
   * Time an async operation and log the result
   */
  async time<T>(operation: string, fn: () => Promise<T>, data?: LogContext): Promise<T> {
    const start = performance.now();
    try {
      const result = await fn();
      const durationMs = Math.round(performance.now() - start);
      this.performance(operation, durationMs, { ...data, success: true });
      return result;
    } catch (error) {
      const durationMs = Math.round(performance.now() - start);
      this.error(`Failed: ${operation}`, error as Error, { ...data, durationMs });
      throw error;
    }
  }

  /**
   * Create a timer for manual timing
   */
  startTimer(operation: string): () => void {
    const start = performance.now();
    return (data?: LogContext) => {
      const durationMs = Math.round(performance.now() - start);
      this.performance(operation, durationMs, data);
    };
  }
}

// ============================================
// Singleton Loggers
// ============================================

/** Root logger instance */
export const logger = new Logger();

/** Create a logger for a specific service */
export function createLogger(service: string): Logger {
  return logger.forService(service);
}

/** Generate a unique request ID */
export function generateRequestId(): string {
  return nanoid(12);
}

// ============================================
// Express/Fastify Middleware Support
// ============================================

export interface HttpLogMiddlewareOptions {
  /** Skip logging for certain paths */
  skip?: (path: string) => boolean;
  /** Custom request ID header */
  requestIdHeader?: string;
}

/**
 * Create HTTP logging middleware context
 */
export function createHttpLogContext(
  req: {
    method: string;
    url: string;
    path?: string;
    headers?: Record<string, string | undefined>;
  },
  requestId: string
): RequestLogContext {
  return {
    requestId,
    method: req.method,
    path: req.path || req.url,
    ipAddress: req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'],
    userAgent: req.headers?.['user-agent'],
  };
}
