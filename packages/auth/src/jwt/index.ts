/**
 * JWT Utilities
 *
 * Edge-compatible JWT utilities using jose library.
 * Works in Node.js, Edge Runtime, and browser environments.
 *
 * @module @apex-talent/auth/jwt
 */

import { SignJWT, jwtVerify, type JWTPayload } from "jose";

// ============================================
// Types
// ============================================

export interface JWTConfig {
  /** Secret key (string or Uint8Array) */
  secret: string | Uint8Array;
  /** Token expiry time (e.g., "7d", "1h", "30m") */
  expiresIn?: string;
  /** JWT algorithm (default: HS256) */
  algorithm?: string;
  /** Token issuer */
  issuer?: string;
  /** Token audience */
  audience?: string;
}

export interface TokenPayload extends JWTPayload {
  [key: string]: unknown;
}

// ============================================
// Configuration
// ============================================

/**
 * Convert string secret to Uint8Array for jose
 */
function getSecretKey(secret: string | Uint8Array): Uint8Array {
  if (typeof secret === "string") {
    return new TextEncoder().encode(secret);
  }
  return secret;
}

/**
 * Validate JWT secret configuration
 */
export function validateJWTSecret(secret: string | undefined, name: string = "JWT_SECRET"): string {
  if (!secret) {
    throw new Error(`${name} environment variable is required`);
  }
  if (secret.length < 32) {
    throw new Error(`${name} must be at least 32 characters for security`);
  }
  return secret;
}

// ============================================
// JWT Operations
// ============================================

/**
 * Create a signed JWT token
 *
 * @param payload - Token payload data
 * @param config - JWT configuration
 * @returns Signed JWT string
 *
 * @example
 * const token = await createJWT(
 *   { userId: '123', email: 'user@example.com' },
 *   { secret: process.env.JWT_SECRET, expiresIn: '7d' }
 * );
 */
export async function createJWT<T extends TokenPayload>(
  payload: T,
  config: JWTConfig
): Promise<string> {
  const secret = getSecretKey(config.secret);
  const algorithm = config.algorithm || "HS256";

  let jwt = new SignJWT(payload)
    .setProtectedHeader({ alg: algorithm })
    .setIssuedAt();

  if (config.expiresIn) {
    jwt = jwt.setExpirationTime(config.expiresIn);
  }

  if (config.issuer) {
    jwt = jwt.setIssuer(config.issuer);
  }

  if (config.audience) {
    jwt = jwt.setAudience(config.audience);
  }

  return jwt.sign(secret);
}

/**
 * Verify and decode a JWT token
 *
 * @param token - JWT string to verify
 * @param config - JWT configuration
 * @returns Decoded payload or null if invalid
 *
 * @example
 * const payload = await verifyJWT(token, { secret: process.env.JWT_SECRET });
 * if (!payload) {
 *   throw new Error('Invalid token');
 * }
 */
export async function verifyJWT<T extends TokenPayload>(
  token: string,
  config: Pick<JWTConfig, "secret" | "issuer" | "audience">
): Promise<T | null> {
  try {
    const secret = getSecretKey(config.secret);

    const { payload } = await jwtVerify(token, secret, {
      issuer: config.issuer,
      audience: config.audience,
    });

    return payload as T;
  } catch {
    return null;
  }
}

/**
 * Decode a JWT without verification (for debugging)
 * WARNING: Do not use for authentication - always verify tokens
 */
export function decodeJWT(token: string): TokenPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf-8")
    );
    return payload;
  } catch {
    return null;
  }
}

/**
 * Check if a JWT is expired (without full verification)
 */
export function isJWTExpired(token: string): boolean {
  const payload = decodeJWT(token);
  if (!payload || !payload.exp) return true;
  return Date.now() >= payload.exp * 1000;
}

/**
 * Get remaining time until JWT expires (in seconds)
 * Returns 0 if token is expired or invalid
 */
export function getJWTTimeToExpiry(token: string): number {
  const payload = decodeJWT(token);
  if (!payload || !payload.exp) return 0;

  const remaining = payload.exp - Math.floor(Date.now() / 1000);
  return Math.max(0, remaining);
}

// ============================================
// Pre-configured JWT Helpers
// ============================================

/**
 * Create a pre-configured JWT factory for a specific use case
 *
 * @example
 * const hrAuth = createJWTFactory({
 *   secret: process.env.JWT_SECRET,
 *   expiresIn: '7d',
 *   issuer: 'securemaxtalent-hr'
 * });
 *
 * const token = await hrAuth.create({ userId: '123' });
 * const payload = await hrAuth.verify(token);
 */
export function createJWTFactory<T extends TokenPayload>(config: JWTConfig) {
  return {
    create: (payload: T) => createJWT(payload, config),
    verify: (token: string) => verifyJWT<T>(token, config),
    decode: decodeJWT,
    isExpired: isJWTExpired,
    getTimeToExpiry: getJWTTimeToExpiry,
  };
}

// Re-export types from jose
export type { JWTPayload };
