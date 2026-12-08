/**
 * @apex-talent/utils
 *
 * Enterprise-grade utilities for the SecureMax Talent ATS platform.
 *
 * Modules:
 * - db: Shared Prisma database client
 * - cache: PostgreSQL-backed distributed caching with in-memory L1
 * - rate-limit: In-memory rate limiting
 * - storage: OneDrive file storage
 * - parsers: Document parsing (PDF, DOCX)
 * - email: SMTP email helpers
 * - oauth: Candidate portal OAuth helpers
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
