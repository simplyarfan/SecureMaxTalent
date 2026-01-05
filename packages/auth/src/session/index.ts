/**
 * Session Management Utilities
 *
 * Provides cookie configuration and session helpers.
 * Framework-agnostic helpers that work with Next.js and other frameworks.
 *
 * @module @apex-talent/auth/session
 */

// ============================================
// Types
// ============================================

export interface CookieConfig {
  /** Cookie name */
  name: string;
  /** HTTP only flag (recommended: true) */
  httpOnly: boolean;
  /** Secure flag (recommended: true in production) */
  secure: boolean;
  /** Same-site policy */
  sameSite: "strict" | "lax" | "none";
  /** Cookie path */
  path: string;
  /** Max age in seconds */
  maxAge: number;
  /** Cookie domain (optional) */
  domain?: string;
}

export interface SessionConfig {
  /** Cookie configuration */
  cookie: CookieConfig;
  /** Environment check for secure cookies */
  isProduction: boolean;
}

// ============================================
// Cookie Configuration Presets
// ============================================

/**
 * Create cookie configuration for authentication
 *
 * @param name - Cookie name
 * @param maxAgeDays - Cookie lifetime in days (default: 7)
 * @returns Cookie configuration object
 */
export function createAuthCookieConfig(
  name: string,
  maxAgeDays: number = 7
): CookieConfig {
  const isProduction = process.env.NODE_ENV === "production";

  return {
    name,
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeDays * 24 * 60 * 60, // Convert days to seconds
  };
}

/**
 * Pre-configured cookie settings for HR Dashboard authentication
 */
export const HR_AUTH_COOKIE = createAuthCookieConfig("auth_token", 7);

/**
 * Pre-configured cookie settings for Candidate Portal authentication
 */
export const PORTAL_AUTH_COOKIE = createAuthCookieConfig("portal_session", 7);

// ============================================
// Email Validation
// ============================================

/**
 * Validate email format
 *
 * @param email - Email address to validate
 * @returns True if email format is valid
 */
export function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Normalize email address (lowercase, trim whitespace)
 */
export function normalizeEmail(email: string): string {
  return email.toLowerCase().trim();
}

// ============================================
// Session Helpers
// ============================================

/**
 * Check if running in production environment
 */
export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/**
 * Get environment-aware base URL
 */
export function getBaseUrl(envKey: string = "NEXT_PUBLIC_APP_URL"): string {
  const url = process.env[envKey];
  if (url) return url;

  // Fallback for development
  if (!isProduction()) {
    return "http://localhost:3000";
  }

  throw new Error(`${envKey} environment variable is required in production`);
}

/**
 * Create a secure callback URL for OAuth flows
 */
export function createCallbackUrl(
  baseUrl: string,
  path: string,
  params?: Record<string, string>
): string {
  const url = new URL(path, baseUrl);

  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.set(key, value);
    });
  }

  return url.toString();
}

// ============================================
// Common Session Payload Types
// ============================================

/**
 * HR Dashboard session payload
 */
export interface HRSessionPayload {
  userId: string;
  email: string;
  role: string;
  companyId: string;
  [key: string]: unknown;
}

/**
 * Candidate Portal session payload
 */
export interface PortalSessionPayload {
  accountId: string;
  email: string;
  fullName: string;
  [key: string]: unknown;
}

/**
 * Generic session validation result
 */
export interface SessionValidationResult<T> {
  valid: boolean;
  payload?: T;
  error?: string;
}

/**
 * Create a session validator function
 */
export function createSessionValidator<T>(
  verifyFn: (token: string) => Promise<T | null>
) {
  return async (token: string | null | undefined): Promise<SessionValidationResult<T>> => {
    if (!token) {
      return { valid: false, error: "No session token provided" };
    }

    const payload = await verifyFn(token);
    if (!payload) {
      return { valid: false, error: "Invalid or expired session" };
    }

    return { valid: true, payload };
  };
}
