// @vitest-environment node
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";

import { hashToken } from "@apex-talent/auth";

// --- Mocks -----------------------------------------------------------------
// vi.mock calls are hoisted above imports, so shared mocks must be hoisted too
const { db, mail, cookieJar } = vi.hoisted(() => ({
  db: {
    user: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  },
  mail: {
    sendVerificationEmail: vi.fn(),
    sendPasswordResetEmail: vi.fn(),
    sendWelcomeEmail: vi.fn(),
    sendNewUserRegistrationNotification: vi.fn(),
  },
  cookieJar: { set: vi.fn(), get: vi.fn(), delete: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ default: db }));
vi.mock("@/lib/smtp-email", () => mail);
vi.mock("@/lib/redis", () => ({ cacheGet: vi.fn(async () => null), cacheSet: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => cookieJar) }));

import {
  hashPassword,
  loginUser,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
  verifyToken,
  isStaffEmail,
  generateToken,
  getCurrentUser,
  signOutEverywhere,
  issuedBefore,
} from "@/lib/auth";

const PASSWORD = "Correct-Horse-9";
const NEW_PASSWORD = "Brand-New-Pass1";
let passwordHash = "";

// Noura is a recruiter with a verified, active account
const noura = () => ({
  id: "noura",
  email: "noura@securemaxtech.com",
  fullName: "Noura Al-Harbi",
  role: "RECRUITER",
  companyId: "company-a",
  avatarUrl: null,
  emailVerified: true,
  microsoftConnected: false,
  microsoftEmail: null,
  isActive: true,
  passwordHash,
});

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("loginUser", () => {
  it("signs in with the right password and sets a session cookie for that company", async () => {
    db.user.findUnique.mockResolvedValue(noura());
    const result = await loginUser("Noura@SecureMaxTech.com", PASSWORD);

    expect(result.success).toBe(true);
    expect(db.user.findUnique.mock.calls[0][0].where).toEqual({ email: "noura@securemaxtech.com" });
    expect(result.user).toMatchObject({ id: "noura", companyId: "company-a" });
    // The password hash never leaves the server
    expect(result.user).not.toHaveProperty("passwordHash");

    const payload = await verifyToken(result.token as string);
    expect(payload).toMatchObject({ userId: "noura", companyId: "company-a", role: "RECRUITER" });
    expect(cookieJar.set).toHaveBeenCalledTimes(1);
  });

  it("makes the cookie last only for the browser session unless Keep me signed in is ticked", async () => {
    db.user.findUnique.mockResolvedValue(noura());
    await loginUser(noura().email, PASSWORD, false);
    expect(cookieJar.set.mock.calls[0][2].maxAge).toBeUndefined();

    await loginUser(noura().email, PASSWORD, true);
    expect(cookieJar.set.mock.calls[1][2].maxAge).toBe(30 * 24 * 60 * 60);
  });

  it("gives the same answer for an unknown email and a wrong password", async () => {
    db.user.findUnique.mockResolvedValue(null);
    const unknown = await loginUser("nobody@securemaxtech.com", PASSWORD);

    db.user.findUnique.mockResolvedValue(noura());
    const wrong = await loginUser(noura().email, "Wrong-Password-1");

    expect(unknown).toEqual({ success: false, error: "Invalid email or password" });
    expect(wrong).toEqual(unknown);
    expect(cookieJar.set).not.toHaveBeenCalled();
  });

  it("does not reveal a deactivated account to someone without the password", async () => {
    db.user.findUnique.mockResolvedValue({ ...noura(), isActive: false });

    const guess = await loginUser(noura().email, "Wrong-Password-1");
    expect(guess.error).toBe("Invalid email or password");

    const owner = await loginUser(noura().email, PASSWORD);
    expect(owner.success).toBe(false);
    expect(owner.error).toMatch(/deactivated/);
    expect(cookieJar.set).not.toHaveBeenCalled();
  });

  it("asks unverified users to verify their email first", async () => {
    db.user.findUnique.mockResolvedValue({ ...noura(), emailVerified: false });
    const result = await loginUser(noura().email, PASSWORD);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/verify your email/);
    expect(cookieJar.set).not.toHaveBeenCalled();
  });

  it("points Microsoft-only accounts to Microsoft sign-in", async () => {
    db.user.findUnique.mockResolvedValue({ ...noura(), passwordHash: null });
    const result = await loginUser(noura().email, PASSWORD);
    expect(result.error).toBe("Please sign in with Microsoft");
  });
});

describe("requestPasswordReset", () => {
  it("answers success for an unknown email without sending anything", async () => {
    db.user.findUnique.mockResolvedValue(null);
    const result = await requestPasswordReset("nobody@securemaxtech.com");
    expect(result).toEqual({ success: true });
    expect(db.user.update).not.toHaveBeenCalled();
    expect(mail.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it("stores only a hash of the reset token and emails the token itself", async () => {
    db.user.findUnique.mockResolvedValue(noura());
    await requestPasswordReset(noura().email);

    const sentToken = mail.sendPasswordResetEmail.mock.calls[0][2] as string;
    const { data } = db.user.update.mock.calls[0][0];
    expect(data.resetToken).toBe(hashToken(sentToken));
    expect(data.resetToken).not.toBe(sentToken);
    expect(data.resetTokenExpires.getTime()).toBeGreaterThan(Date.now());
  });
});

describe("resetPassword", () => {
  it("rejects a weak password before looking up the token", async () => {
    const result = await resetPassword("any-token", "short");
    expect(result.success).toBe(false);
    expect(db.user.findFirst).not.toHaveBeenCalled();
  });

  it("looks the token up by its hash and only while it is unexpired", async () => {
    db.user.findFirst.mockResolvedValue(null);
    const result = await resetPassword("token-from-email", NEW_PASSWORD);

    expect(result).toEqual({ success: false, error: "Invalid or expired reset link" });
    const { where } = db.user.findFirst.mock.calls[0][0];
    expect(where.resetToken).toBe(hashToken("token-from-email"));
    expect(where.resetTokenExpires.gt).toBeInstanceOf(Date);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("sets the new password and clears the token so the link works once", async () => {
    db.user.findFirst.mockResolvedValue(noura());
    const result = await resetPassword("token-from-email", NEW_PASSWORD);

    expect(result.success).toBe(true);
    const { where, data } = db.user.update.mock.calls[0][0];
    expect(where).toEqual({ id: "noura" });
    expect(data).toMatchObject({ resetToken: null, resetTokenExpires: null });
    expect(data.passwordHash).not.toBe(NEW_PASSWORD);
    expect(data.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it("signs the account out on every device", async () => {
    db.user.findFirst.mockResolvedValue(noura());
    await resetPassword("token-from-email", NEW_PASSWORD);

    const cutoff = db.user.update.mock.calls[1][0];
    expect(cutoff.where).toEqual({ id: "noura" });
    expect(cutoff.data.sessionsValidFrom).toBeInstanceOf(Date);
    // A reset is not a sign-in: no cookie is handed out
    expect(cookieJar.set).not.toHaveBeenCalled();
  });
});

describe("verifyEmail", () => {
  it("looks the token up by its hash and clears it once used", async () => {
    db.user.findFirst.mockResolvedValue(noura());
    const result = await verifyEmail("verify-token");

    expect(result.success).toBe(true);
    expect(db.user.findFirst.mock.calls[0][0].where.emailVerifyToken).toBe(hashToken("verify-token"));
    expect(db.user.update.mock.calls[0][0].data).toEqual({
      emailVerified: true,
      emailVerifyToken: null,
      emailVerifyExpires: null,
    });
  });

  it("rejects an unknown or expired link", async () => {
    db.user.findFirst.mockResolvedValue(null);
    const result = await verifyEmail("old-token");
    expect(result.success).toBe(false);
    expect(db.user.update).not.toHaveBeenCalled();
  });
});

describe("isStaffEmail", () => {
  it("only lets company email domains create hiring team accounts", () => {
    expect(isStaffEmail("Noura@SecureMaxTech.com")).toBe(true);
    expect(isStaffEmail("someone@gmail.com")).toBe(false);
    expect(isStaffEmail("attacker@securemaxtech.com.evil.io")).toBe(false);
  });
});

describe("signing out everywhere", () => {
  const SECOND_MS = 1000;
  const sessionFor = (iat: number) => ({ ...noura(), sessionsValidFrom: new Date(iat * SECOND_MS) });

  it("treats a session issued before the cut-off as signed out, and later ones as fine", () => {
    expect(issuedBefore(100, null)).toBe(false);
    expect(issuedBefore(99, new Date(100 * SECOND_MS))).toBe(true);
    expect(issuedBefore(100, new Date(100 * SECOND_MS))).toBe(false);
    expect(issuedBefore(undefined, new Date(100 * SECOND_MS))).toBe(true);
  });

  it("refuses a cookie from before the password changed", async () => {
    const token = await generateToken({ userId: "noura", email: noura().email, role: "RECRUITER", companyId: "company-a", fullName: "Noura Al-Harbi" });
    const { iat } = (await verifyToken(token)) as { iat: number };
    cookieJar.get.mockReturnValue({ value: token });

    db.user.findUnique.mockResolvedValue(sessionFor(iat + 1));
    expect(await getCurrentUser()).toBeNull();
  });

  it("keeps the device that changed the password signed in with a fresh cookie", async () => {
    const old = await generateToken(
      { userId: "noura", email: noura().email, role: "RECRUITER", companyId: "company-a", fullName: "Noura Al-Harbi" },
      { remember: true }
    );
    cookieJar.get.mockReturnValue({ value: old });
    db.user.update.mockResolvedValue(noura());

    await signOutEverywhere("noura", true);

    const [, fresh, options] = cookieJar.set.mock.calls[0];
    expect(fresh).not.toBe(old);
    // Keep me signed in carries over to the new cookie
    expect(options.maxAge).toBe(30 * 24 * 60 * 60);
    const cutoff = db.user.update.mock.calls[0][0].data.sessionsValidFrom as Date;
    const { iat } = (await verifyToken(fresh)) as { iat: number };
    expect(issuedBefore(iat, cutoff)).toBe(false);
  });
});
