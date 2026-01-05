/**
 * Enterprise Error Code System
 *
 * Error codes follow the pattern: DOMAIN_CATEGORY_SPECIFIC
 *
 * Domains:
 * - AUTH: Authentication & Authorization
 * - VAL: Validation
 * - DB: Database
 * - EXT: External Services
 * - BIZ: Business Logic
 * - SYS: System/Infrastructure
 *
 * HTTP Status mapping is deterministic from error code
 */

export const ErrorCodes = {
  // ============================================
  // AUTHENTICATION ERRORS (401)
  // ============================================
  AUTH_INVALID_CREDENTIALS: {
    code: 'AUTH_INVALID_CREDENTIALS',
    message: 'Invalid email or password',
    httpStatus: 401,
    userMessage: 'The email or password you entered is incorrect. Please try again.',
  },
  AUTH_TOKEN_EXPIRED: {
    code: 'AUTH_TOKEN_EXPIRED',
    message: 'Authentication token has expired',
    httpStatus: 401,
    userMessage: 'Your session has expired. Please sign in again.',
  },
  AUTH_TOKEN_INVALID: {
    code: 'AUTH_TOKEN_INVALID',
    message: 'Invalid authentication token',
    httpStatus: 401,
    userMessage: 'Your session is invalid. Please sign in again.',
  },
  AUTH_TOKEN_MISSING: {
    code: 'AUTH_TOKEN_MISSING',
    message: 'Authentication token is required',
    httpStatus: 401,
    userMessage: 'Please sign in to continue.',
  },
  AUTH_ACCOUNT_DISABLED: {
    code: 'AUTH_ACCOUNT_DISABLED',
    message: 'User account is disabled',
    httpStatus: 401,
    userMessage: 'Your account has been deactivated. Please contact support.',
  },
  AUTH_EMAIL_NOT_VERIFIED: {
    code: 'AUTH_EMAIL_NOT_VERIFIED',
    message: 'Email address not verified',
    httpStatus: 401,
    userMessage: 'Please verify your email address before signing in.',
  },
  AUTH_REFRESH_TOKEN_INVALID: {
    code: 'AUTH_REFRESH_TOKEN_INVALID',
    message: 'Invalid refresh token',
    httpStatus: 401,
    userMessage: 'Your session could not be refreshed. Please sign in again.',
  },

  // ============================================
  // AUTHORIZATION ERRORS (403)
  // ============================================
  AUTH_FORBIDDEN: {
    code: 'AUTH_FORBIDDEN',
    message: 'Access denied',
    httpStatus: 403,
    userMessage: 'You do not have permission to perform this action.',
  },
  AUTH_INSUFFICIENT_ROLE: {
    code: 'AUTH_INSUFFICIENT_ROLE',
    message: 'Insufficient role permissions',
    httpStatus: 403,
    userMessage: 'Your role does not have access to this feature.',
  },
  AUTH_COMPANY_MISMATCH: {
    code: 'AUTH_COMPANY_MISMATCH',
    message: 'Resource belongs to a different company',
    httpStatus: 403,
    userMessage: 'You do not have access to this resource.',
  },
  AUTH_RESOURCE_OWNERSHIP: {
    code: 'AUTH_RESOURCE_OWNERSHIP',
    message: 'User does not own this resource',
    httpStatus: 403,
    userMessage: 'You can only modify your own resources.',
  },

  // ============================================
  // VALIDATION ERRORS (400)
  // ============================================
  VAL_INVALID_INPUT: {
    code: 'VAL_INVALID_INPUT',
    message: 'Invalid input data',
    httpStatus: 400,
    userMessage: 'Please check your input and try again.',
  },
  VAL_REQUIRED_FIELD: {
    code: 'VAL_REQUIRED_FIELD',
    message: 'Required field is missing',
    httpStatus: 400,
    userMessage: 'Please fill in all required fields.',
  },
  VAL_INVALID_EMAIL: {
    code: 'VAL_INVALID_EMAIL',
    message: 'Invalid email format',
    httpStatus: 400,
    userMessage: 'Please enter a valid email address.',
  },
  VAL_INVALID_PASSWORD: {
    code: 'VAL_INVALID_PASSWORD',
    message: 'Password does not meet requirements',
    httpStatus: 400,
    userMessage: 'Password must be at least 8 characters with uppercase, lowercase, and numbers.',
  },
  VAL_INVALID_UUID: {
    code: 'VAL_INVALID_UUID',
    message: 'Invalid UUID format',
    httpStatus: 400,
    userMessage: 'The provided ID is invalid.',
  },
  VAL_INVALID_FILE_TYPE: {
    code: 'VAL_INVALID_FILE_TYPE',
    message: 'File type not allowed',
    httpStatus: 400,
    userMessage: 'Please upload a file in a supported format (PDF, DOC, DOCX).',
  },
  VAL_FILE_TOO_LARGE: {
    code: 'VAL_FILE_TOO_LARGE',
    message: 'File size exceeds limit',
    httpStatus: 400,
    userMessage: 'The file is too large. Maximum size is 10MB.',
  },
  VAL_INVALID_DATE: {
    code: 'VAL_INVALID_DATE',
    message: 'Invalid date format',
    httpStatus: 400,
    userMessage: 'Please enter a valid date.',
  },
  VAL_INVALID_PHONE: {
    code: 'VAL_INVALID_PHONE',
    message: 'Invalid phone number format',
    httpStatus: 400,
    userMessage: 'Please enter a valid phone number.',
  },

  // ============================================
  // RESOURCE ERRORS (404, 409)
  // ============================================
  RES_NOT_FOUND: {
    code: 'RES_NOT_FOUND',
    message: 'Resource not found',
    httpStatus: 404,
    userMessage: 'The requested item could not be found.',
  },
  RES_CANDIDATE_NOT_FOUND: {
    code: 'RES_CANDIDATE_NOT_FOUND',
    message: 'Candidate not found',
    httpStatus: 404,
    userMessage: 'The candidate you are looking for does not exist.',
  },
  RES_JOB_NOT_FOUND: {
    code: 'RES_JOB_NOT_FOUND',
    message: 'Job not found',
    httpStatus: 404,
    userMessage: 'The job posting you are looking for does not exist.',
  },
  RES_APPLICATION_NOT_FOUND: {
    code: 'RES_APPLICATION_NOT_FOUND',
    message: 'Application not found',
    httpStatus: 404,
    userMessage: 'The application you are looking for does not exist.',
  },
  RES_USER_NOT_FOUND: {
    code: 'RES_USER_NOT_FOUND',
    message: 'User not found',
    httpStatus: 404,
    userMessage: 'The user account could not be found.',
  },
  RES_ALREADY_EXISTS: {
    code: 'RES_ALREADY_EXISTS',
    message: 'Resource already exists',
    httpStatus: 409,
    userMessage: 'This item already exists.',
  },
  RES_DUPLICATE_EMAIL: {
    code: 'RES_DUPLICATE_EMAIL',
    message: 'Email already registered',
    httpStatus: 409,
    userMessage: 'An account with this email already exists.',
  },
  RES_DUPLICATE_APPLICATION: {
    code: 'RES_DUPLICATE_APPLICATION',
    message: 'Application already exists',
    httpStatus: 409,
    userMessage: 'You have already applied for this position.',
  },

  // ============================================
  // BUSINESS LOGIC ERRORS (422)
  // ============================================
  BIZ_INVALID_STATUS_TRANSITION: {
    code: 'BIZ_INVALID_STATUS_TRANSITION',
    message: 'Invalid status transition',
    httpStatus: 422,
    userMessage: 'This status change is not allowed.',
  },
  BIZ_JOB_NOT_PUBLISHED: {
    code: 'BIZ_JOB_NOT_PUBLISHED',
    message: 'Job is not published',
    httpStatus: 422,
    userMessage: 'Applications can only be submitted for published jobs.',
  },
  BIZ_JOB_CLOSED: {
    code: 'BIZ_JOB_CLOSED',
    message: 'Job is no longer accepting applications',
    httpStatus: 422,
    userMessage: 'This position is no longer accepting applications.',
  },
  BIZ_CANDIDATE_ALREADY_HIRED: {
    code: 'BIZ_CANDIDATE_ALREADY_HIRED',
    message: 'Candidate is already hired',
    httpStatus: 422,
    userMessage: 'This candidate has already been hired.',
  },
  BIZ_OFFER_ALREADY_SENT: {
    code: 'BIZ_OFFER_ALREADY_SENT',
    message: 'Offer has already been sent',
    httpStatus: 422,
    userMessage: 'An offer has already been sent for this application.',
  },
  BIZ_INTERVIEW_TIME_CONFLICT: {
    code: 'BIZ_INTERVIEW_TIME_CONFLICT',
    message: 'Interview time conflicts with existing schedule',
    httpStatus: 422,
    userMessage: 'This time slot conflicts with another interview.',
  },

  // ============================================
  // RATE LIMITING ERRORS (429)
  // ============================================
  RATE_LIMIT_EXCEEDED: {
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Rate limit exceeded',
    httpStatus: 429,
    userMessage: 'Too many requests. Please wait a moment and try again.',
  },
  RATE_LIMIT_AUTH: {
    code: 'RATE_LIMIT_AUTH',
    message: 'Authentication rate limit exceeded',
    httpStatus: 429,
    userMessage: 'Too many login attempts. Please try again in 15 minutes.',
  },
  RATE_LIMIT_API: {
    code: 'RATE_LIMIT_API',
    message: 'API rate limit exceeded',
    httpStatus: 429,
    userMessage: 'You have made too many requests. Please slow down.',
  },

  // ============================================
  // EXTERNAL SERVICE ERRORS (502, 503)
  // ============================================
  EXT_SERVICE_UNAVAILABLE: {
    code: 'EXT_SERVICE_UNAVAILABLE',
    message: 'External service unavailable',
    httpStatus: 503,
    userMessage: 'A required service is temporarily unavailable. Please try again later.',
  },
  EXT_MICROSOFT_ERROR: {
    code: 'EXT_MICROSOFT_ERROR',
    message: 'Microsoft API error',
    httpStatus: 502,
    userMessage: 'Unable to connect to Microsoft services. Please try again.',
  },
  EXT_EMAIL_FAILED: {
    code: 'EXT_EMAIL_FAILED',
    message: 'Failed to send email',
    httpStatus: 502,
    userMessage: 'Unable to send email. Please try again later.',
  },
  EXT_AI_SERVICE_ERROR: {
    code: 'EXT_AI_SERVICE_ERROR',
    message: 'AI service error',
    httpStatus: 502,
    userMessage: 'AI analysis is temporarily unavailable. Please try again.',
  },
  EXT_STORAGE_ERROR: {
    code: 'EXT_STORAGE_ERROR',
    message: 'File storage error',
    httpStatus: 502,
    userMessage: 'Unable to process file. Please try again.',
  },

  // ============================================
  // DATABASE ERRORS (500)
  // ============================================
  DB_CONNECTION_ERROR: {
    code: 'DB_CONNECTION_ERROR',
    message: 'Database connection failed',
    httpStatus: 500,
    userMessage: 'Unable to connect to database. Please try again.',
  },
  DB_QUERY_ERROR: {
    code: 'DB_QUERY_ERROR',
    message: 'Database query failed',
    httpStatus: 500,
    userMessage: 'An error occurred while processing your request.',
  },
  DB_TRANSACTION_ERROR: {
    code: 'DB_TRANSACTION_ERROR',
    message: 'Database transaction failed',
    httpStatus: 500,
    userMessage: 'The operation could not be completed. Please try again.',
  },
  DB_CONSTRAINT_VIOLATION: {
    code: 'DB_CONSTRAINT_VIOLATION',
    message: 'Database constraint violation',
    httpStatus: 400,
    userMessage: 'The data you provided conflicts with existing records.',
  },

  // ============================================
  // SYSTEM ERRORS (500)
  // ============================================
  SYS_INTERNAL_ERROR: {
    code: 'SYS_INTERNAL_ERROR',
    message: 'Internal server error',
    httpStatus: 500,
    userMessage: 'An unexpected error occurred. Our team has been notified.',
  },
  SYS_CONFIG_ERROR: {
    code: 'SYS_CONFIG_ERROR',
    message: 'Configuration error',
    httpStatus: 500,
    userMessage: 'A server configuration error occurred. Please contact support.',
  },
  SYS_MAINTENANCE: {
    code: 'SYS_MAINTENANCE',
    message: 'System under maintenance',
    httpStatus: 503,
    userMessage: 'The system is under maintenance. Please try again later.',
  },
} as const;

export type ErrorCode = keyof typeof ErrorCodes;
export type ErrorDefinition = (typeof ErrorCodes)[ErrorCode];
