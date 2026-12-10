/**
 * Passwordless sign-in codes for the careers site.
 *
 * A 6 digit code is emailed to the candidate. Only an HMAC of the code is stored, keyed with
 * PORTAL_JWT_SECRET, so a leaked table can't be brute forced offline.
 */

import { createHmac, randomInt, timingSafeEqual } from "crypto";

export const LOGIN_CODE_LENGTH = 6;
export const LOGIN_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const LOGIN_CODE_MAX_ATTEMPTS = 5;
export const LOGIN_CODE_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds between emails
export const MIN_NAME_LENGTH = 2;

const LOGIN_CODE_PATTERN = new RegExp(`^\\d{${LOGIN_CODE_LENGTH}}$`);

export interface LoginCodeRecord {
  codeHash: string;
  attempts: number;
  expiresAt: Date;
}

export type LoginCodeCheck = "ok" | "expired" | "too_many_attempts" | "wrong_code";

function getSecret(): string {
  const secret = process.env.PORTAL_JWT_SECRET;
  if (!secret) throw new Error("PORTAL_JWT_SECRET environment variable is required");
  return secret;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** A uniformly random code, zero padded, e.g. "048213". */
export function generateLoginCode(): string {
  return randomInt(0, 10 ** LOGIN_CODE_LENGTH).toString().padStart(LOGIN_CODE_LENGTH, "0");
}

export function isWellFormedCode(code: string): boolean {
  return LOGIN_CODE_PATTERN.test(code);
}

/** The code is bound to the email, so a code sent to one address can't sign in another. */
export function hashLoginCode(email: string, code: string): string {
  return createHmac("sha256", getSecret()).update(`${normalizeEmail(email)}:${code}`).digest("hex");
}

export function checkLoginCode(record: LoginCodeRecord, email: string, code: string, now: Date = new Date()): LoginCodeCheck {
  if (record.expiresAt.getTime() <= now.getTime()) return "expired";
  if (record.attempts >= LOGIN_CODE_MAX_ATTEMPTS) return "too_many_attempts";
  if (!isWellFormedCode(code)) return "wrong_code";

  const expected = Buffer.from(record.codeHash, "hex");
  const actual = Buffer.from(hashLoginCode(email, code), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual) ? "ok" : "wrong_code";
}

/** Readable message for each failed check, shown on the sign-in screen. */
export const LOGIN_CODE_ERRORS: Record<Exclude<LoginCodeCheck, "ok">, string> = {
  expired: "That code has expired. Send a new one.",
  too_many_attempts: "Too many wrong tries. Send a new code.",
  wrong_code: "That code isn't right. Check the email and try again.",
};
