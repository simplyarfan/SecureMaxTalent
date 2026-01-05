/**
 * Password Utilities
 *
 * Provides secure password hashing and validation using bcrypt.
 * Designed for consistency across all apps in the monorepo.
 *
 * @module @apex-talent/auth/password
 */

import bcrypt from "bcryptjs";
import crypto from "crypto";

// ============================================
// Configuration
// ============================================

/**
 * Bcrypt rounds for password hashing
 * 12 is the recommended minimum for production
 */
export const BCRYPT_ROUNDS = 12;

// ============================================
// Password Hashing
// ============================================

/**
 * Hash a password using bcrypt
 *
 * @param password - Plain text password to hash
 * @returns Bcrypt hash
 *
 * @example
 * const hash = await hashPassword('myPassword123');
 * await db.user.update({ data: { passwordHash: hash } });
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

/**
 * Compare a plain text password with a bcrypt hash
 *
 * @param password - Plain text password to verify
 * @param hash - Bcrypt hash to compare against
 * @returns True if password matches hash
 *
 * @example
 * const isValid = await verifyPassword(inputPassword, user.passwordHash);
 * if (!isValid) throw new Error('Invalid password');
 */
export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// ============================================
// Password Validation
// ============================================

export interface PasswordValidationResult {
  valid: boolean;
  error?: string;
  score?: number;
  suggestions?: string[];
}

/**
 * Password strength requirements
 */
export const PASSWORD_REQUIREMENTS = {
  minLength: 8,
  requireUppercase: true,
  requireLowercase: true,
  requireNumber: true,
  requireSpecial: false, // Optional but recommended
} as const;

/**
 * Validate password strength against requirements
 *
 * Requirements:
 * - Minimum 8 characters
 * - At least one uppercase letter
 * - At least one lowercase letter
 * - At least one number
 *
 * @param password - Password to validate
 * @returns Validation result with error message if invalid
 *
 * @example
 * const result = validatePassword('weakpw');
 * if (!result.valid) {
 *   return { error: result.error };
 * }
 */
export function validatePassword(password: string): PasswordValidationResult {
  const suggestions: string[] = [];
  let score = 0;

  if (password.length < PASSWORD_REQUIREMENTS.minLength) {
    return {
      valid: false,
      error: `Password must be at least ${PASSWORD_REQUIREMENTS.minLength} characters long`,
      score: 0,
      suggestions: ["Use a longer password"],
    };
  }
  score += 1;

  if (PASSWORD_REQUIREMENTS.requireUppercase && !/[A-Z]/.test(password)) {
    return {
      valid: false,
      error: "Password must contain at least one uppercase letter",
      score,
      suggestions: ["Add an uppercase letter"],
    };
  }
  score += 1;

  if (PASSWORD_REQUIREMENTS.requireLowercase && !/[a-z]/.test(password)) {
    return {
      valid: false,
      error: "Password must contain at least one lowercase letter",
      score,
      suggestions: ["Add a lowercase letter"],
    };
  }
  score += 1;

  if (PASSWORD_REQUIREMENTS.requireNumber && !/[0-9]/.test(password)) {
    return {
      valid: false,
      error: "Password must contain at least one number",
      score,
      suggestions: ["Add a number"],
    };
  }
  score += 1;

  // Bonus points
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;
  if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) score += 1;

  // Suggestions for improvement
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    suggestions.push("Add a special character for extra security");
  }
  if (password.length < 12) {
    suggestions.push("Longer passwords are more secure");
  }

  return {
    valid: true,
    score,
    suggestions: suggestions.length > 0 ? suggestions : undefined,
  };
}

/**
 * Check if password is valid (simple boolean version)
 */
export function isValidPassword(password: string): boolean {
  return validatePassword(password).valid;
}

// ============================================
// Token Hashing
// ============================================

/**
 * Hash a token using SHA-256 for secure storage
 *
 * SECURITY: Never store plaintext tokens in the database.
 * Always hash tokens before storage and compare hashed values.
 *
 * @param token - Token to hash
 * @returns SHA-256 hex hash
 *
 * @example
 * const token = generateSecureToken();
 * const hashedToken = hashToken(token);
 * await db.user.update({ data: { resetToken: hashedToken } });
 */
export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Generate a cryptographically secure random token
 *
 * @param length - Number of random bytes (default: 32, produces 64 hex chars)
 * @returns Hex-encoded random token
 */
export function generateSecureToken(length: number = 32): string {
  return crypto.randomBytes(length).toString("hex");
}

/**
 * Generate a URL-safe random token (for email links)
 */
export function generateUrlSafeToken(length: number = 32): string {
  return crypto.randomBytes(length).toString("base64url");
}

// ============================================
// Token Expiry Helpers
// ============================================

export interface TokenWithExpiry {
  token: string;
  expires: Date;
}

/**
 * Generate a token with expiry for email verification
 * Default: 24 hours
 */
export function generateEmailVerificationToken(
  expiresInMs: number = 24 * 60 * 60 * 1000
): TokenWithExpiry {
  return {
    token: generateSecureToken(),
    expires: new Date(Date.now() + expiresInMs),
  };
}

/**
 * Generate a token with expiry for password reset
 * Default: 1 hour
 */
export function generatePasswordResetToken(
  expiresInMs: number = 60 * 60 * 1000
): TokenWithExpiry {
  return {
    token: generateSecureToken(),
    expires: new Date(Date.now() + expiresInMs),
  };
}

/**
 * Check if a token has expired
 */
export function isTokenExpired(expiryDate: Date): boolean {
  return new Date() > expiryDate;
}
