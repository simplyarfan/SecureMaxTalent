/**
 * @apex-talent/auth
 *
 * Unified authentication utilities for the SecureMax Talent ATS platform.
 *
 * Modules:
 * - jwt: Edge-compatible JWT operations using jose
 * - password: Secure password hashing and validation with bcrypt
 * - session: Cookie configuration and session helpers
 *
 * @example
 * // Import specific modules
 * import { createJWT, verifyJWT } from '@apex-talent/auth/jwt';
 * import { hashPassword, validatePassword } from '@apex-talent/auth/password';
 * import { HR_AUTH_COOKIE, validateEmail } from '@apex-talent/auth/session';
 *
 * // Or import everything
 * import { createJWT, hashPassword, HR_AUTH_COOKIE } from '@apex-talent/auth';
 */

// ============================================
// JWT Module
// ============================================
export {
  createJWT,
  verifyJWT,
  decodeJWT,
  isJWTExpired,
  getJWTTimeToExpiry,
  createJWTFactory,
  validateJWTSecret,
  type JWTConfig,
  type TokenPayload,
  type JWTPayload,
} from "./jwt";

// ============================================
// Password Module
// ============================================
export {
  // Constants
  BCRYPT_ROUNDS,
  PASSWORD_REQUIREMENTS,
  // Password hashing
  hashPassword,
  verifyPassword,
  // Password validation
  validatePassword,
  isValidPassword,
  // Token utilities
  hashToken,
  generateSecureToken,
  generateUrlSafeToken,
  // Token with expiry
  generateEmailVerificationToken,
  generatePasswordResetToken,
  isTokenExpired,
  // Types
  type PasswordValidationResult,
  type TokenWithExpiry,
} from "./password";

// ============================================
// Session Module
// ============================================
export {
  // Cookie configuration
  createAuthCookieConfig,
  HR_AUTH_COOKIE,
  PORTAL_AUTH_COOKIE,
  // Email utilities
  validateEmail,
  normalizeEmail,
  // Session helpers
  isProduction,
  getBaseUrl,
  createCallbackUrl,
  createSessionValidator,
  // Types
  type CookieConfig,
  type SessionConfig,
  type HRSessionPayload,
  type PortalSessionPayload,
  type SessionValidationResult,
} from "./session";
