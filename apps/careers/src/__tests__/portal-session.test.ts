// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

import { hashToken } from "@apex-talent/auth";

// --- Mocks -----------------------------------------------------------------
const { db, cookieJar, mail } = vi.hoisted(() => ({
  db: { candidateAccount: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() } },
  cookieJar: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
  mail: { sendPasswordResetEmail: vi.fn(), sendPasswordResetConfirmationEmail: vi.fn() },
}));
// The shared test setup stubs the auth package; these tests need the real tokens and hashes
vi.mock("@apex-talent/auth", async () => vi.importActual("@apex-talent/auth"));
vi.mock("@/lib/db", () => ({ default: db }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => cookieJar) }));
vi.mock("@/lib/smtp-email", () => mail);
vi.mock("@/lib/rate-limit", () => ({
  checkSharedRateLimit: vi.fn(async () => ({ success: true, remaining: 1, resetTime: Date.now() })),
  createRateLimitKey: (...parts: string[]) => parts.join(":"),
  getClientIP: () => "127.0.0.1",
  RATE_LIMIT_PRESETS: { auth: { limit: 5, windowMs: 1 }, passwordReset: { limit: 3, windowMs: 1 } },
}));


import { createToken, getSession, verifyToken } from "@/lib/portal-auth";
import { POST as forgotPassword } from "@/app/api/portal/auth/forgot-password/route";
import { POST as resetPassword } from "@/app/api/portal/auth/reset-password/route";

const SECOND_MS = 1000;
const post = (body: unknown) => new Request("http://test", { method: "POST", body: JSON.stringify(body) });

async function signedIn() {
  const token = await createToken({ accountId: "acct-layla", email: "layla@example.com", fullName: "Layla Haddad" });
  cookieJar.get.mockReturnValue({ value: token });
  const { iat } = (await verifyToken(token)) as unknown as { iat: number };
  return iat;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getSession", () => {
  it("keeps a candidate signed in while the account is unchanged", async () => {
    await signedIn();
    db.candidateAccount.findUnique.mockResolvedValue({ sessionsValidFrom: null });
    expect(await getSession()).toMatchObject({ accountId: "acct-layla" });
  });

  it("signs out a deleted account", async () => {
    await signedIn();
    db.candidateAccount.findUnique.mockResolvedValue(null);
    expect(await getSession()).toBeNull();
  });

  it("signs out a session from before a password reset", async () => {
    const iat = await signedIn();
    db.candidateAccount.findUnique.mockResolvedValue({ sessionsValidFrom: new Date((iat + 1) * SECOND_MS) });
    expect(await getSession()).toBeNull();
  });
});

describe("candidate password reset", () => {
  it("stores only a hash of the emailed token", async () => {
    db.candidateAccount.findUnique.mockResolvedValue({ id: "acct-layla", email: "layla@example.com", fullName: "Layla Haddad" });
    await forgotPassword(post({ email: "layla@example.com" }));

    const emailed = mail.sendPasswordResetEmail.mock.calls[0][2] as string;
    expect(db.candidateAccount.update.mock.calls[0][0].data.resetToken).toBe(hashToken(emailed));
  });

  it("looks the token up by its hash and signs out every device", async () => {
    db.candidateAccount.findFirst.mockResolvedValue({ id: "acct-layla", email: "layla@example.com", fullName: "Layla Haddad" });
    const res = await resetPassword(post({ token: "token-from-email", password: "Brand-New-Pass1" }));

    expect(res.status).toBe(200);
    expect(db.candidateAccount.findFirst.mock.calls[0][0].where.resetToken).toBe(hashToken("token-from-email"));
    const { data } = db.candidateAccount.update.mock.calls[0][0];
    expect(data).toMatchObject({ resetToken: null, resetTokenExpiry: null });
    expect(data.sessionsValidFrom).toBeInstanceOf(Date);
  });
});
