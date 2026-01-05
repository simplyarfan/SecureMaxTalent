import crypto from "crypto";

// ============================================
// Configuration
// ============================================

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const TAG_LENGTH = 16;
const SALT_LENGTH = 32;
const KEY_LENGTH = 32;

// Get encryption key from environment
function getEncryptionKey(): Buffer {
  const key = process.env.ENCRYPTION_KEY;

  if (!key) {
    // In development, use a default key (NOT for production!)
    if (process.env.NODE_ENV === "development") {
      console.warn(
        "WARNING: Using default encryption key. Set ENCRYPTION_KEY in production!"
      );
      return crypto.scryptSync("development-key-do-not-use-in-production", "salt", KEY_LENGTH);
    }
    throw new Error("ENCRYPTION_KEY environment variable is required");
  }

  // If key is already 32 bytes (64 hex chars), use it directly
  if (key.length === 64 && /^[0-9a-fA-F]+$/.test(key)) {
    return Buffer.from(key, "hex");
  }

  // Otherwise, derive key from the string using scrypt
  const salt = crypto.createHash("sha256").update("apex-talent-salt").digest();
  return crypto.scryptSync(key, salt, KEY_LENGTH);
}

// ============================================
// Encryption Functions
// ============================================

/**
 * Encrypt a string value
 * Returns base64 encoded string containing: salt + iv + tag + encrypted data
 */
export function encrypt(plaintext: string): string {
  const key = getEncryptionKey();

  // Generate random IV
  const iv = crypto.randomBytes(IV_LENGTH);

  // Create cipher
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  // Encrypt data
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);

  // Get auth tag
  const tag = cipher.getAuthTag();

  // Combine iv + tag + encrypted data
  const combined = Buffer.concat([iv, tag, encrypted]);

  return combined.toString("base64");
}

/**
 * Decrypt a previously encrypted value
 */
export function decrypt(encryptedBase64: string): string {
  const key = getEncryptionKey();

  // Decode from base64
  const combined = Buffer.from(encryptedBase64, "base64");

  // Extract parts
  const iv = combined.subarray(0, IV_LENGTH);
  const tag = combined.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const encrypted = combined.subarray(IV_LENGTH + TAG_LENGTH);

  // Create decipher
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  // Decrypt
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}

/**
 * Check if a string is encrypted (basic check)
 */
export function isEncrypted(value: string): boolean {
  try {
    const decoded = Buffer.from(value, "base64");
    // Minimum length: IV (16) + Tag (16) + at least 1 byte of data
    return decoded.length >= IV_LENGTH + TAG_LENGTH + 1;
  } catch {
    return false;
  }
}

/**
 * Safely encrypt a value, returning null if encryption fails
 */
export function safeEncrypt(plaintext: string | null | undefined): string | null {
  if (!plaintext) return null;
  try {
    return encrypt(plaintext);
  } catch (error) {
    console.error("Encryption failed:", error);
    return null;
  }
}

/**
 * Safely decrypt a value, returning null if decryption fails
 */
export function safeDecrypt(encryptedValue: string | null | undefined): string | null {
  if (!encryptedValue) return null;
  try {
    return decrypt(encryptedValue);
  } catch (error) {
    console.error("Decryption failed:", error);
    return null;
  }
}

// ============================================
// Token-Specific Helpers
// ============================================

/**
 * Encrypt OAuth tokens for storage
 */
export function encryptTokens(tokens: {
  accessToken: string;
  refreshToken?: string;
}): {
  encryptedAccessToken: string;
  encryptedRefreshToken: string | null;
} {
  return {
    encryptedAccessToken: encrypt(tokens.accessToken),
    encryptedRefreshToken: tokens.refreshToken ? encrypt(tokens.refreshToken) : null,
  };
}

/**
 * Decrypt OAuth tokens from storage
 */
export function decryptTokens(encrypted: {
  encryptedAccessToken: string | null;
  encryptedRefreshToken: string | null;
}): {
  accessToken: string | null;
  refreshToken: string | null;
} {
  return {
    accessToken: safeDecrypt(encrypted.encryptedAccessToken),
    refreshToken: safeDecrypt(encrypted.encryptedRefreshToken),
  };
}

// ============================================
// Key Generation Utility
// ============================================

/**
 * Generate a new random encryption key (32 bytes = 64 hex chars)
 * Use this to generate a key for the ENCRYPTION_KEY env variable
 */
export function generateEncryptionKey(): string {
  return crypto.randomBytes(KEY_LENGTH).toString("hex");
}
