/**
 * Structured Logger for Careers Portal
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
 * logger.info('Candidate registered', { email: 'test@example.com' });
 * logger.error('Application failed', error, { applicationId: '456' });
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
    // JSON format for production
    return JSON.stringify({
      timestamp,
      level,
      service: 'careers-portal',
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
  return `[${timestamp}] ${level.toUpperCase()} [careers] ${message}${contextStr}${errorStr}`;
}

class Logger {
  private context: LogContext;

  constructor(context: LogContext = {}) {
    this.context = context;
  }

  child(additionalContext: LogContext): Logger {
    return new Logger({ ...this.context, ...additionalContext });
  }

  forService(service: string): Logger {
    return this.child({ service });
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

  authEvent(event: 'login' | 'logout' | 'register' | 'password_reset' | 'verify_email', success: boolean, context?: LogContext): void {
    const level = success ? 'info' : 'warn';
    this[level](`Portal Auth: ${event}`, { authEvent: event, success, ...context });
  }

  applicationEvent(event: string, context?: LogContext): void {
    this.info(`Application: ${event}`, { applicationEvent: event, ...context });
  }
}

// Export singleton logger
export const logger = new Logger();

// Export for creating service-specific loggers
export function createLogger(service: string): Logger {
  return logger.forService(service);
}

export type { Logger, LogContext };
