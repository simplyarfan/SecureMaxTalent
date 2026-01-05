/**
 * Enterprise Error Handling Module
 *
 * Provides comprehensive error handling with:
 * - Typed error codes
 * - Custom error classes
 * - Error wrapping utilities
 * - Assertion helpers
 */

export { ErrorCodes, type ErrorCode, type ErrorDefinition } from './error-codes';

export {
  AppError,
  AuthenticationError,
  AuthorizationError,
  ValidationAppError,
  NotFoundError,
  ConflictError,
  BusinessError,
  RateLimitError,
  ExternalServiceError,
  DatabaseError,
  SystemError,
  wrapError,
  isAppError,
  getErrorMessage,
  assertOrThrow,
  assertExists,
  assertCompanyAccess,
  assertRole,
  type ErrorContext,
  type ValidationError,
  type SerializedError,
  type DetailedError,
} from './app-error';
