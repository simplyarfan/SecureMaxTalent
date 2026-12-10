import { describe, it, expect } from "vitest";
import {
  checkLoginCode,
  generateLoginCode,
  hashLoginCode,
  isWellFormedCode,
  normalizeEmail,
  LOGIN_CODE_MAX_ATTEMPTS,
  LOGIN_CODE_TTL_MS,
} from "./login-code";

const EMAIL = "majed@example.com";
const later = () => new Date(Date.now() + LOGIN_CODE_TTL_MS);

describe("login codes", () => {
  it("generates 6 digit codes, keeping leading zeros", () => {
    for (let i = 0; i < 200; i++) {
      expect(generateLoginCode()).toMatch(/^\d{6}$/);
    }
  });

  it("rejects anything that is not 6 digits", () => {
    expect(isWellFormedCode("123456")).toBe(true);
    expect(isWellFormedCode("12345")).toBe(false);
    expect(isWellFormedCode("12a456")).toBe(false);
    expect(isWellFormedCode(" 123456")).toBe(false);
  });

  it("never stores the code itself and binds it to the email", () => {
    const hash = hashLoginCode(EMAIL, "123456");
    expect(hash).not.toContain("123456");
    expect(hash).toBe(hashLoginCode(" Majed@Example.com ", "123456"));
    expect(hash).not.toBe(hashLoginCode("someone@example.com", "123456"));
  });

  it("accepts the right code", () => {
    const record = { codeHash: hashLoginCode(EMAIL, "048213"), attempts: 0, expiresAt: later() };
    expect(checkLoginCode(record, EMAIL, "048213")).toBe("ok");
  });

  it("rejects a wrong code", () => {
    const record = { codeHash: hashLoginCode(EMAIL, "048213"), attempts: 0, expiresAt: later() };
    expect(checkLoginCode(record, EMAIL, "048214")).toBe("wrong_code");
    expect(checkLoginCode(record, "other@example.com", "048213")).toBe("wrong_code");
  });

  it("rejects an expired code even when it is right", () => {
    const record = { codeHash: hashLoginCode(EMAIL, "048213"), attempts: 0, expiresAt: new Date(Date.now() - 1) };
    expect(checkLoginCode(record, EMAIL, "048213")).toBe("expired");
  });

  it("locks the code after too many wrong tries", () => {
    const record = { codeHash: hashLoginCode(EMAIL, "048213"), attempts: LOGIN_CODE_MAX_ATTEMPTS, expiresAt: later() };
    expect(checkLoginCode(record, EMAIL, "048213")).toBe("too_many_attempts");
  });

  it("normalizes emails", () => {
    expect(normalizeEmail("  Majed@Example.COM ")).toBe(EMAIL);
  });
});
