/**
 * Structured Logger for Next.js Web App
 *
 * Provides consistent logging with:
 * - Log levels (debug, info, warn, error)
 * - Automatic timestamps
 * - Sensitive data redaction
 * - Context propagation
 * - JSON output in production
 *
 * Usage:
 * ```ts
 * import { logger } from '@/lib/logger';
 *
 * logger.info('User logged in', { userId: '123' });
 * logger.error('Failed to process', error, { requestId: '456' });
 * ```
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogContext {
  [key: string]: unknown;
}

// Sensitive keys to redact
const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'resettoken',
  'apikey',
  'secret',
  'authorization',
  'cookie',
  'microsoftaccesstoken',
  'microsoftrefreshtoken',
  'emailverifytoken',
  'verificationtoken',
]);

const REDACTED = '[REDACTED]';

/**
 * Recursively redact sensitive fields
 */
function redactSensitive(obj: unknown, depth = 0): unknown {
  if (depth > 10 || obj === null || obj === undefined) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => redactSensitive(item, depth + 1));
  }

  if (typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      const lowerKey = key.toLowerCase();
      if (SENSITIVE_KEYS.has(lowerKey) || lowerKey.includes('password') || lowerKey.includes('secret')) {
        result[key] = REDACTED;
      } else if (typeof value === 'string' && lowerKey.includes('token') && value.length > 20) {
        result[key] = `${value.slice(0, 4)}...${value.slice(-4)}`;
      } else {
        result[key] = redactSensitive(value, depth + 1);
      }
    }
    return result;
  }

  return obj;
}

const isProduction = process.env.NODE_ENV === 'production';
const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};
const minLevel = (process.env.LOG_LEVEL as LogLevel) || (isProduction ? 'info' : 'debug');

function shouldLog(level: LogLevel): boolean {
  return LOG_LEVEL_PRIORITY[level] >= LOG_LEVEL_PRIORITY[minLevel];
}

function formatMessage(level: LogLevel, message: string, context?: LogContext, error?: Error): string {
  const timestamp = new Date().toISOString();
  const safeContext = context ? redactSensitive(context) : undefined;

  if (isProduction) {
    // JSON format for production (easier to parse by log aggregators)
    return JSON.stringify({
      timestamp,
      level,
      message,
      ...(safeContext as object),
      ...(error && {
        error: {
          name: error.name,
          message: error.message,
          stack: error.stack,
        },
      }),
    });
  }

  // Human-readable format for development
  const contextStr = safeContext ? ` ${JSON.stringify(safeContext)}` : '';
  const errorStr = error ? `\n  Error: ${error.message}\n  Stack: ${error.stack}` : '';
  return `[${timestamp}] ${level.toUpperCase()} ${message}${contextStr}${errorStr}`;
}

class Logger {
  private context: LogContext;

  constructor(context: LogContext = {}) {
    this.context = context;
  }

  /**
   * Create a child logger with additional context
   */
  child(additionalContext: LogContext): Logger {
    return new Logger({ ...this.context, ...additionalContext });
  }

  /**
   * Create a logger for a specific service/module
   */
  forService(service: string): Logger {
    return this.child({ service });
  }

  /**
   * Create a logger for a specific user
   */
  forUser(userId: string, companyId?: string): Logger {
    return this.child({ userId, companyId });
  }

  debug(message: string, context?: LogContext): void {
    if (shouldLog('debug')) {
      console.debug(formatMessage('debug', message, { ...this.context, ...context }));
    }
  }

  info(message: string, context?: LogContext): void {
    if (shouldLog('info')) {
      console.info(formatMessage('info', message, { ...this.context, ...context }));
    }
  }

  warn(message: string, context?: LogContext | Error): void {
    if (shouldLog('warn')) {
      if (context instanceof Error) {
        console.warn(formatMessage('warn', message, this.context, context));
      } else {
        console.warn(formatMessage('warn', message, { ...this.context, ...context }));
      }
    }
  }

  error(message: string, error?: Error | LogContext, additionalContext?: LogContext): void {
    if (shouldLog('error')) {
      if (error instanceof Error) {
        console.error(formatMessage('error', message, { ...this.context, ...additionalContext }, error));
      } else {
        console.error(formatMessage('error', message, { ...this.context, ...error }));
      }
    }
  }

  /**
   * Log an authentication event
   */
  authEvent(event: 'login' | 'logout' | 'register' | 'password_reset' | 'token_refresh', success: boolean, context?: LogContext): void {
    const level = success ? 'info' : 'warn';
    this[level](`Auth: ${event}`, { authEvent: event, success, ...context });
  }

  /**
   * Log a security event
   */
  securityEvent(event: string, severity: 'low' | 'medium' | 'high' | 'critical', context?: LogContext): void {
    const level = severity === 'critical' || severity === 'high' ? 'error' : 'warn';
    this[level](`Security: ${event}`, { securityEvent: event, severity, ...context });
  }

  /**
   * Log API request/response
   */
  apiRequest(method: string, path: string, statusCode: number, durationMs?: number, context?: LogContext): void {
    const level = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';
    this[level](`${method} ${path} ${statusCode}`, { method, path, statusCode, durationMs, ...context });
  }

  /**
   * Time an async operation
   */
  async time<T>(operation: string, fn: () => Promise<T>, context?: LogContext): Promise<T> {
    const start = performance.now();
    try {
      const result = await fn();
      const durationMs = Math.round(performance.now() - start);
      this.debug(`${operation} completed`, { operation, durationMs, ...context });
      return result;
    } catch (error) {
      const durationMs = Math.round(performance.now() - start);
      this.error(`${operation} failed`, error as Error, { operation, durationMs, ...context });
      throw error;
    }
  }
}

// Export singleton logger
export const logger = new Logger();

// Export for creating service-specific loggers
export function createLogger(service: string): Logger {
  return logger.forService(service);
}

export type { Logger, LogContext };
