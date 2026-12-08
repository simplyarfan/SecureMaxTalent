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
