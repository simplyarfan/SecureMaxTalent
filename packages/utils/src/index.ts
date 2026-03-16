/**
 * @apex-talent/utils
 *
 * Enterprise-grade utilities for the SecureMax Talent ATS platform.
 *
 * Modules:
 * - errors: Structured error handling with error codes
 * - logger: Enterprise logging with Pino
 * - security: Token hashing, password validation, security constants
 * - validation: Zod schemas and validation helpers
 * - db: Shared Prisma database client
 * - cache: PostgreSQL-backed distributed caching with in-memory L1
 * - rate-limit: In-memory rate limiting
 * - storage: OneDrive file storage
 * - parsers: Document parsing (PDF, DOCX)
 *
 * @example
 * // Import specific modules
 * import { prisma } from '@apex-talent/utils/db';
 * import { cacheGet, CACHE_KEYS } from '@apex-talent/utils/cache';
 * import { checkRateLimit } from '@apex-talent/utils/rate-limit';
 * import { uploadFile } from '@apex-talent/utils/storage';
 * import { parseDocument } from '@apex-talent/utils/parsers';
 */

// ============================================
// Errors
// ============================================
export {
  ErrorCodes,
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
  type ErrorCode,
  type ErrorDefinition,
  type ErrorContext,
  type ValidationError,
  type SerializedError,
  type DetailedError,
} from './errors';

// ============================================
// Logger
// ============================================
export {
  Logger,
  logger,
  createLogger,
  generateRequestId,
  createHttpLogContext,
  type LogContext,
  type RequestLogContext,
  type ErrorLogContext,
  type HttpLogMiddlewareOptions,
} from './logger';

// ============================================
// Security
// ============================================
export {
  // Constants
  BCRYPT_ROUNDS,
  TOKEN_EXPIRY,
  JWT_CONFIG,
  RATE_LIMIT_PRESETS,
  FILE_LIMITS,
  COOKIE_CONFIG,
  // Token functions
  generateSecureToken,
  generateUrlSafeToken,
  generateOTP,
  hashToken,
  verifyToken,
  generateTokenPair,
  generatePasswordResetToken,
  generateEmailVerifyToken,
  // Password validation
  validatePassword,
  isValidPassword,
  // Email validation
  validateEmail,
  normalizeEmail,
  // Sanitization
  sanitizeString,
  sanitizeObject,
  // UUID validation
  isValidUUID,
  assertValidUUID,
  // File validation
  validateCVFile,
  // Environment
  requireEnv,
  getEnv,
  validateEnvVars,
  type PasswordValidationResult,
} from './security';

// ============================================
// Validation Schemas
// ============================================
export {
  // Common schemas
  uuidSchema,
  emailSchema,
  passwordSchema,
  strongPasswordSchema,
  phoneSchema,
  urlSchema,
  nonEmptyStringSchema,
  nameSchema,
  // Pagination
  paginationSchema,
  paginatedResponseSchema,
  // Auth
  loginSchema,
  registerSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  // User
  userRoleSchema,
  updateUserSchema,
  // Job
  jobStatusSchema,
  employmentTypeSchema,
  jobVisibilitySchema,
  createJobSchema,
  updateJobSchema,
  // Candidate
  createCandidateSchema,
  updateCandidateSchema,
  // Application
  applicationStatusSchema,
  applicationSourceSchema,
  createApplicationSchema,
  updateApplicationStatusSchema,
  // Interview
  interviewTypeSchema,
  interviewStatusSchema,
  scheduleInterviewSchema,
  updateInterviewSchema,
  // Note
  createNoteSchema,
  // File
  fileUploadSchema,
  // Search/Filter
  searchSchema,
  candidateFilterSchema,
  jobFilterSchema,
  applicationFilterSchema,
  // Helpers
  safeValidate,
  formatZodErrors,
  validateOrThrow,
  // Types
  type PaginationParams,
  type LoginInput,
  type RegisterInput,
  type CreateJobInput,
  type UpdateJobInput,
  type CreateCandidateInput,
  type UpdateCandidateInput,
  type CreateApplicationInput,
  type ScheduleInterviewInput,
  type CreateNoteInput,
} from './validation';

// ============================================
// Email
// ============================================
export {
  sendEmail,
  testEmailConnection,
  getEmailWrapper,
  createEmailTransporter,
  resetTransporter,
  getEmailConfig,
  createActionBox,
  createAlternativeLinkBox,
  createNoticeBox,
  createSignature,
  type SendEmailOptions,
  type EmailConfig,
  type EmailWrapperOptions,
} from './email';

// ============================================
// OAuth
// ============================================
export {
  // Types
  type OAuthProvider,
  type OAuthProviderConfig,
  type OAuthUserInfo,
  type OAuthTokens,
  // Config
  oauthProviderDefaults,
  createOAuthConfig,
  getOAuthConfig,
  oauthConfig,
  // URL helpers
  getRedirectUri,
  getAuthorizationUrl,
  // Token exchange
  exchangeCodeForTokens,
  // User info
  fetchUserInfo,
  // Utilities
  generateStateToken,
  isOAuthConfigured,
  getConfiguredProviders,
} from './oauth';
