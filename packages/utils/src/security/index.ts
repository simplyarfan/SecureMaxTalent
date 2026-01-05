/**
 * Enterprise Security Utilities
 *
 * Features:
 * - Secure token generation and hashing
 * - Password validation
 * - Input sanitization
 * - Security constants
 */

import { createHash, randomBytes, timingSafeEqual } from 'crypto';

// ============================================
// Security Constants
// ============================================

/** Minimum bcrypt rounds for password hashing */
export const BCRYPT_ROUNDS = 12;

/** Token expiry durations in milliseconds */
export const TOKEN_EXPIRY = {
  /** Email verification - 24 hours */
  EMAIL_VERIFY: 24 * 60 * 60 * 1000,
  /** Password reset - 1 hour */
  PASSWORD_RESET: 60 * 60 * 1000,
  /** Magic link - 15 minutes */
  MAGIC_LINK: 15 * 60 * 1000,
  /** Session refresh - 7 days */
  SESSION_REFRESH: 7 * 24 * 60 * 60 * 1000,
  /** Access token - 15 minutes */
  ACCESS_TOKEN: 15 * 60 * 1000,
  /** Refresh token - 7 days */
  REFRESH_TOKEN: 7 * 24 * 60 * 60 * 1000,
} as const;

/** JWT configuration */
export const JWT_CONFIG = {
  /** Access token expiry */
  ACCESS_TOKEN_EXPIRY: '15m',
  /** Refresh token expiry */
  REFRESH_TOKEN_EXPIRY: '7d',
  /** Algorithm */
  ALGORITHM: 'HS256' as const,
} as const;

/** Rate limit presets */
export const RATE_LIMIT_PRESETS = {
  /** Authentication endpoints */
  auth: { limit: 5, windowMs: 15 * 60 * 1000 }, // 5 per 15 minutes
  /** Registration endpoint */
  register: { limit: 3, windowMs: 60 * 60 * 1000 }, // 3 per hour
  /** Password reset */
  passwordReset: { limit: 3, windowMs: 60 * 60 * 1000 }, // 3 per hour
  /** General API */
  api: { limit: 100, windowMs: 60 * 1000 }, // 100 per minute
  /** Sensitive operations */
  sensitive: { limit: 10, windowMs: 60 * 1000 }, // 10 per minute
  /** File upload */
  upload: { limit: 20, windowMs: 60 * 60 * 1000 }, // 20 per hour
  /** AI operations */
  ai: { limit: 30, windowMs: 60 * 60 * 1000 }, // 30 per hour
} as const;

/** File upload limits */
export const FILE_LIMITS = {
  /** Maximum file size in bytes (10MB) */
  MAX_FILE_SIZE: 10 * 1024 * 1024,
  /** Maximum simple upload size for OneDrive (4MB) */
  SIMPLE_UPLOAD_MAX: 4 * 1024 * 1024,
  /** Chunk size for large uploads (10MB) */
  CHUNK_SIZE: 10 * 1024 * 1024,
  /** Allowed MIME types for CV uploads */
  ALLOWED_CV_TYPES: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ] as const,
  /** Allowed extensions for CV uploads */
  ALLOWED_CV_EXTENSIONS: ['.pdf', '.doc', '.docx'] as const,
} as const;

/** Cookie configuration */
export const COOKIE_CONFIG = {
  /** Session cookie name */
  SESSION_COOKIE: 'auth_token',
  /** Portal session cookie name */
  PORTAL_COOKIE: 'portal_session',
  /** Cookie options for production */
  OPTIONS: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
  },
} as const;

// ============================================
// Token Generation
// ============================================

/**
 * Generate a cryptographically secure random token
 * @param length - Length of the token in bytes (default: 32)
 * @returns Hex-encoded token string
 */
export function generateSecureToken(length: number = 32): string {
  return randomBytes(length).toString('hex');
}

/**
 * Generate a URL-safe token
 * @param length - Length of the token in bytes (default: 32)
 * @returns Base64url-encoded token string
 */
export function generateUrlSafeToken(length: number = 32): string {
  return randomBytes(length)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

/**
 * Generate a numeric OTP code
 * @param length - Number of digits (default: 6)
 * @returns Numeric OTP string
 */
export function generateOTP(length: number = 6): string {
  const max = Math.pow(10, length);
  const min = Math.pow(10, length - 1);
  const num = Math.floor(Math.random() * (max - min)) + min;
  return num.toString();
}

// ============================================
// Token Hashing (for storage)
// ============================================

/**
 * Hash a token for secure storage using SHA-256
 *
 * IMPORTANT: Always hash tokens before storing in database!
 * Store the hash, but give the plain token to the user.
 *
 * @param token - Plain text token
 * @returns SHA-256 hash of the token
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Verify a token against its stored hash
 *
 * Uses timing-safe comparison to prevent timing attacks.
 *
 * @param token - Plain text token provided by user
 * @param storedHash - SHA-256 hash stored in database
 * @returns True if token matches the hash
 */
export function verifyToken(token: string, storedHash: string): boolean {
  const tokenHash = hashToken(token);
  try {
    return timingSafeEqual(
      Buffer.from(tokenHash, 'hex'),
      Buffer.from(storedHash, 'hex')
    );
  } catch {
    // Length mismatch or invalid hex
    return false;
  }
}

/**
 * Generate a token with its hash for storage
 *
 * @returns Object with plainToken (give to user) and hashedToken (store in DB)
 */
export function generateTokenPair(): { plainToken: string; hashedToken: string } {
  const plainToken = generateSecureToken(32);
  const hashedToken = hashToken(plainToken);
  return { plainToken, hashedToken };
}

/**
 * Generate a password reset token with hash and expiry
 */
export function generatePasswordResetToken(): {
  plainToken: string;
  hashedToken: string;
  expiresAt: Date;
} {
  const { plainToken, hashedToken } = generateTokenPair();
  const expiresAt = new Date(Date.now() + TOKEN_EXPIRY.PASSWORD_RESET);
  return { plainToken, hashedToken, expiresAt };
}

/**
 * Generate an email verification token with hash and expiry
 */
export function generateEmailVerifyToken(): {
  plainToken: string;
  hashedToken: string;
  expiresAt: Date;
} {
  const { plainToken, hashedToken } = generateTokenPair();
  const expiresAt = new Date(Date.now() + TOKEN_EXPIRY.EMAIL_VERIFY);
  return { plainToken, hashedToken, expiresAt };
}

// ============================================
// Password Validation
// ============================================

export interface PasswordValidationResult {
  valid: boolean;
  errors: string[];
  strength: 'weak' | 'fair' | 'good' | 'strong';
  score: number;
}

/**
 * Validate password strength with detailed feedback
 *
 * Requirements:
 * - Minimum 8 characters
 * - At least one uppercase letter
 * - At least one lowercase letter
 * - At least one number
 * - (Optional) At least one special character for strong passwords
 *
 * @param password - Password to validate
 * @returns Validation result with errors and strength
 */
export function validatePassword(password: string): PasswordValidationResult {
  const errors: string[] = [];
  let score = 0;

  // Length check
  if (password.length < 8) {
    errors.push('Password must be at least 8 characters long');
  } else {
    score += 1;
    if (password.length >= 12) score += 1;
    if (password.length >= 16) score += 1;
  }

  // Uppercase check
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  } else {
    score += 1;
  }

  // Lowercase check
  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  } else {
    score += 1;
  }

  // Number check
  if (!/[0-9]/.test(password)) {
    errors.push('Password must contain at least one number');
  } else {
    score += 1;
  }

  // Special character bonus
  if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
    score += 2;
  }

  // Determine strength
  let strength: PasswordValidationResult['strength'];
  if (score <= 3) {
    strength = 'weak';
  } else if (score <= 5) {
    strength = 'fair';
  } else if (score <= 7) {
    strength = 'good';
  } else {
    strength = 'strong';
  }

  return {
    valid: errors.length === 0,
    errors,
    strength,
    score: Math.min(score, 10),
  };
}

/**
 * Simple password validation (returns boolean)
 */
export function isValidPassword(password: string): boolean {
  return validatePassword(password).valid;
}

// ============================================
// Email Validation
// ============================================

/**
 * Validate email format
 *
 * Uses a comprehensive regex that covers most valid email formats.
 */
export function validateEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  if (email.length > 254) return false; // RFC 5321

  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
  return emailRegex.test(email);
}

/**
 * Normalize email address
 * - Lowercase
 * - Trim whitespace
 */
export function normalizeEmail(email: string): string {
  return email.toLowerCase().trim();
}

// ============================================
// Input Sanitization
// ============================================

/**
 * Sanitize a string for safe display
 * - Removes null bytes
 * - Trims whitespace
 * - Limits length
 */
export function sanitizeString(
  input: string,
  maxLength: number = 1000
): string {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/\0/g, '') // Remove null bytes
    .trim()
    .slice(0, maxLength);
}

/**
 * Sanitize an object's string values recursively
 */
export function sanitizeObject<T extends Record<string, unknown>>(
  obj: T,
  maxStringLength: number = 1000
): T {
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      result[key] = sanitizeString(value, maxStringLength);
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      result[key] = sanitizeObject(value as Record<string, unknown>, maxStringLength);
    } else {
      result[key] = value;
    }
  }

  return result as T;
}

// ============================================
// UUID Validation
// ============================================

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Validate UUID format
 */
export function isValidUUID(id: string): boolean {
  if (!id || typeof id !== 'string') return false;
  return UUID_REGEX.test(id);
}

/**
 * Assert valid UUID or throw
 */
export function assertValidUUID(id: string, fieldName: string = 'id'): void {
  if (!isValidUUID(id)) {
    throw new Error(`Invalid UUID format for ${fieldName}: ${id}`);
  }
}

// ============================================
// File Validation
// ============================================

/**
 * Validate file for CV upload
 */
export function validateCVFile(file: {
  type?: string;
  size?: number;
  name?: string;
}): { valid: boolean; error?: string } {
  // Check MIME type
  if (file.type && !FILE_LIMITS.ALLOWED_CV_TYPES.includes(file.type as typeof FILE_LIMITS.ALLOWED_CV_TYPES[number])) {
    return {
      valid: false,
      error: 'Invalid file type. Please upload a PDF or Word document.',
    };
  }

  // Check file size
  if (file.size && file.size > FILE_LIMITS.MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `File is too large. Maximum size is ${FILE_LIMITS.MAX_FILE_SIZE / 1024 / 1024}MB.`,
    };
  }

  // Check extension
  if (file.name) {
    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
    if (!FILE_LIMITS.ALLOWED_CV_EXTENSIONS.includes(ext as typeof FILE_LIMITS.ALLOWED_CV_EXTENSIONS[number])) {
      return {
        valid: false,
        error: 'Invalid file extension. Please upload a .pdf, .doc, or .docx file.',
      };
    }
  }

  return { valid: true };
}

// ============================================
// Environment Validation
// ============================================

/**
 * Get required environment variable or throw
 */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} environment variable is required`);
  }
  return value;
}

/**
 * Get optional environment variable with default
 */
export function getEnv(name: string, defaultValue: string): string {
  return process.env[name] || defaultValue;
}

/**
 * Validate all required environment variables
 */
export function validateEnvVars(required: string[]): void {
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}
