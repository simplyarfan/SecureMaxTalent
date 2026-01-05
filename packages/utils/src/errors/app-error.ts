/**
 * Enterprise Application Error System
 *
 * Provides structured error handling with:
 * - Unique error IDs for tracking
 * - Error codes for programmatic handling
 * - User-friendly messages for frontend display
 * - Detailed context for debugging
 * - Stack traces preserved
 * - Serialization support
 */

import { nanoid } from 'nanoid';
import { ErrorCodes, type ErrorCode, type ErrorDefinition } from './error-codes';

/**
 * Error context for additional debugging information
 */
export interface ErrorContext {
  /** The user ID who encountered the error */
  userId?: string;
  /** The company ID context */
  companyId?: string;
  /** The resource type being accessed */
  resourceType?: string;
  /** The resource ID being accessed */
  resourceId?: string;
  /** The HTTP method */
  method?: string;
  /** The request path */
  path?: string;
  /** Request ID for tracing */
  requestId?: string;
  /** IP address of the client */
  ipAddress?: string;
  /** User agent string */
  userAgent?: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
  /** Validation errors array */
  validationErrors?: ValidationError[];
  /** The original error if wrapping */
  cause?: Error;
}

/**
 * Validation error structure
 */
export interface ValidationError {
  field: string;
  message: string;
  code?: string;
  value?: unknown;
}

/**
 * Serialized error format for API responses
 */
export interface SerializedError {
  success: false;
  error: {
    id: string;
    code: string;
    message: string;
    userMessage: string;
    httpStatus: number;
    timestamp: string;
    validationErrors?: ValidationError[];
  };
}

/**
 * Detailed error format for logging
 */
export interface DetailedError extends SerializedError {
  error: SerializedError['error'] & {
    context?: Omit<ErrorContext, 'cause'>;
    stack?: string;
  };
}

/**
 * Enterprise Application Error
 *
 * Base error class for all application errors with full context support.
 */
export class AppError extends Error {
  /** Unique error ID for tracking */
  public readonly id: string;

  /** Error code for programmatic handling */
  public readonly code: string;

  /** HTTP status code */
  public readonly httpStatus: number;

  /** User-friendly message for frontend display */
  public readonly userMessage: string;

  /** Timestamp when error occurred */
  public readonly timestamp: Date;

  /** Error context for debugging */
  public readonly context: ErrorContext;

  /** Whether this error is operational (expected) vs programming error */
  public readonly isOperational: boolean;

  constructor(
    errorDef: ErrorDefinition | ErrorCode,
    context: ErrorContext = {},
    customMessage?: string
  ) {
    const def = typeof errorDef === 'string' ? ErrorCodes[errorDef] : errorDef;

    super(customMessage || def.message);

    this.id = nanoid(12);
    this.code = def.code;
    this.httpStatus = def.httpStatus;
    this.userMessage = def.userMessage;
    this.timestamp = new Date();
    this.context = context;
    this.isOperational = true;

    // Preserve the original error's stack if available
    if (context.cause?.stack) {
      this.stack = `${this.stack}\nCaused by: ${context.cause.stack}`;
    }

    // Maintain proper prototype chain
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace?.(this, this.constructor);
  }

  /**
   * Serialize error for API response (safe for client)
   */
  toJSON(): SerializedError {
    return {
      success: false,
      error: {
        id: this.id,
        code: this.code,
        message: this.message,
        userMessage: this.userMessage,
        httpStatus: this.httpStatus,
        timestamp: this.timestamp.toISOString(),
        ...(this.context.validationErrors && {
          validationErrors: this.context.validationErrors,
        }),
      },
    };
  }

  /**
   * Get detailed error for logging (includes sensitive context)
   */
  toDetailedJSON(): DetailedError {
    const { cause, ...safeContext } = this.context;
    return {
      success: false,
      error: {
        id: this.id,
        code: this.code,
        message: this.message,
        userMessage: this.userMessage,
        httpStatus: this.httpStatus,
        timestamp: this.timestamp.toISOString(),
        context: safeContext,
        stack: this.stack,
        ...(this.context.validationErrors && {
          validationErrors: this.context.validationErrors,
        }),
      },
    };
  }

  /**
   * Create error with additional context
   */
  withContext(additionalContext: Partial<ErrorContext>): AppError {
    return new AppError(
      ErrorCodes[this.code as ErrorCode] || {
        code: this.code,
        message: this.message,
        httpStatus: this.httpStatus,
        userMessage: this.userMessage,
      },
      { ...this.context, ...additionalContext },
      this.message
    );
  }

  /**
   * Check if error matches a specific code
   */
  is(code: ErrorCode): boolean {
    return this.code === code;
  }

  /**
   * Check if error is a client error (4xx)
   */
  isClientError(): boolean {
    return this.httpStatus >= 400 && this.httpStatus < 500;
  }

  /**
   * Check if error is a server error (5xx)
   */
  isServerError(): boolean {
    return this.httpStatus >= 500;
  }
}

// ============================================
// Specialized Error Classes
// ============================================

/**
 * Authentication Error (401)
 */
export class AuthenticationError extends AppError {
  constructor(
    errorDef: ErrorDefinition | ErrorCode = ErrorCodes.AUTH_TOKEN_INVALID,
    context: ErrorContext = {}
  ) {
    super(errorDef, context);
  }
}

/**
 * Authorization Error (403)
 */
export class AuthorizationError extends AppError {
  constructor(
    errorDef: ErrorDefinition | ErrorCode = ErrorCodes.AUTH_FORBIDDEN,
    context: ErrorContext = {}
  ) {
    super(errorDef, context);
  }
}

/**
 * Validation Error (400)
 */
export class ValidationAppError extends AppError {
  constructor(
    validationErrors: ValidationError[],
    context: ErrorContext = {}
  ) {
    super(
      ErrorCodes.VAL_INVALID_INPUT,
      { ...context, validationErrors },
      `Validation failed: ${validationErrors.map((e) => e.message).join(', ')}`
    );
  }
}

/**
 * Not Found Error (404)
 */
export class NotFoundError extends AppError {
  constructor(
    resourceType: string,
    resourceId?: string,
    context: ErrorContext = {}
  ) {
    super(
      'RES_NOT_FOUND',
      { ...context, resourceType, resourceId },
      `${resourceType} not found${resourceId ? `: ${resourceId}` : ''}`
    );
  }
}

/**
 * Conflict Error (409)
 */
export class ConflictError extends AppError {
  constructor(
    errorDef: ErrorDefinition | ErrorCode = ErrorCodes.RES_ALREADY_EXISTS,
    context: ErrorContext = {}
  ) {
    super(errorDef, context);
  }
}

/**
 * Business Logic Error (422)
 */
export class BusinessError extends AppError {
  constructor(
    errorDef: ErrorDefinition | ErrorCode,
    context: ErrorContext = {}
  ) {
    super(errorDef, context);
  }
}

/**
 * Rate Limit Error (429)
 */
export class RateLimitError extends AppError {
  public readonly retryAfter: number;

  constructor(
    retryAfterSeconds: number,
    errorDef: ErrorDefinition | ErrorCode = ErrorCodes.RATE_LIMIT_EXCEEDED,
    context: ErrorContext = {}
  ) {
    super(errorDef, context);
    this.retryAfter = retryAfterSeconds;
  }
}

/**
 * External Service Error (502/503)
 */
export class ExternalServiceError extends AppError {
  public readonly serviceName: string;

  constructor(
    serviceName: string,
    errorDef: ErrorDefinition | ErrorCode = ErrorCodes.EXT_SERVICE_UNAVAILABLE,
    context: ErrorContext = {}
  ) {
    super(errorDef, { ...context, metadata: { ...context.metadata, serviceName } });
    this.serviceName = serviceName;
  }
}

/**
 * Database Error (500)
 */
export class DatabaseError extends AppError {
  constructor(
    errorDef: ErrorDefinition | ErrorCode = ErrorCodes.DB_QUERY_ERROR,
    context: ErrorContext = {}
  ) {
    super(errorDef, context);
  }
}

/**
 * System Error (500)
 */
export class SystemError extends AppError {
  constructor(
    message: string,
    context: ErrorContext = {}
  ) {
    super(ErrorCodes.SYS_INTERNAL_ERROR, context, message);
  }
}

// ============================================
// Error Wrapping Utilities
// ============================================

/**
 * Wrap an unknown error into an AppError
 */
export function wrapError(error: unknown, context: ErrorContext = {}): AppError {
  if (error instanceof AppError) {
    return error.withContext(context);
  }

  if (error instanceof Error) {
    return new AppError(
      ErrorCodes.SYS_INTERNAL_ERROR,
      { ...context, cause: error },
      error.message
    );
  }

  return new AppError(
    ErrorCodes.SYS_INTERNAL_ERROR,
    context,
    String(error)
  );
}

/**
 * Type guard to check if error is an AppError
 */
export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

/**
 * Safely extract error message
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof AppError) {
    return error.userMessage;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

/**
 * Assert condition or throw error
 */
export function assertOrThrow(
  condition: boolean,
  errorDef: ErrorDefinition | ErrorCode,
  context?: ErrorContext
): asserts condition {
  if (!condition) {
    throw new AppError(errorDef, context);
  }
}

/**
 * Assert resource exists or throw NotFoundError
 */
export function assertExists<T>(
  value: T | null | undefined,
  resourceType: string,
  resourceId?: string
): asserts value is T {
  if (value === null || value === undefined) {
    throw new NotFoundError(resourceType, resourceId);
  }
}

/**
 * Assert company ownership
 */
export function assertCompanyAccess(
  resourceCompanyId: string | null | undefined,
  userCompanyId: string,
  resourceType: string,
  resourceId?: string
): void {
  if (resourceCompanyId !== userCompanyId) {
    throw new AuthorizationError(ErrorCodes.AUTH_COMPANY_MISMATCH, {
      resourceType,
      resourceId,
      companyId: userCompanyId,
      metadata: { resourceCompanyId },
    });
  }
}

/**
 * Assert user has required role
 */
export function assertRole(
  userRole: string,
  allowedRoles: string[],
  context?: ErrorContext
): void {
  if (!allowedRoles.includes(userRole)) {
    throw new AuthorizationError(ErrorCodes.AUTH_INSUFFICIENT_ROLE, {
      ...context,
      metadata: { ...context?.metadata, userRole, allowedRoles },
    });
  }
}
