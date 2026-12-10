// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// "Continue with Microsoft" must leave the Microsoft connection saved, for new and existing people,
// so nobody has to connect Microsoft again in Settings after signing in with it.
const { db, graph, auth } = vi.hoisted(() => ({
  db: { user: { findUnique: vi.fn() } },
  graph: {
    exchangeCodeForTokens: vi.fn(),
    saveMicrosoftTokens: vi.fn(async () => undefined),
  },
  auth: {
    generateToken: vi.fn(async () => "jwt"),
    setAuthCookie: vi.fn(async () => undefined),
    createUserFromMicrosoft: vi.fn(),
    isStaffEmail: vi.fn((email: string) => email.toLowerCase().endsWith("@securemaxtech.com")),
  },
}));
vi.mock("@/lib/db", () => ({ default: db }));
vi.mock("@/lib/microsoft-graph", () => graph);
vi.mock("@/lib/auth", () => auth);
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "oauth_state" ? { value: "abc:" } : undefined) }),
}));

import { GET } from "@/app/api/auth/microsoft/callback/route";

const TOKENS = {
  accessToken: "a",
  refreshToken: "r",
  expiresAt: new Date(),
  email: "Layla@SecureMaxTech.com",
  name: "Layla Mansour",
};
const callback = () => GET(new NextRequest("http://test/api/auth/microsoft/callback?code=c&state=login:abc"));

beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_APP_URL = "http://test";
  graph.exchangeCodeForTokens.mockResolvedValue(TOKENS);
});

describe("Microsoft sign-in", () => {
  it("creates the account on first sign-in and keeps Microsoft connected", async () => {
    db.user.findUnique.mockResolvedValue(null);
    auth.createUserFromMicrosoft.mockResolvedValue({
      id: "new-1", email: "layla@securemaxtech.com", fullName: "Layla Mansour", role: "RECRUITER", companyId: "co",
    });

    const res = await callback();

    expect(auth.createUserFromMicrosoft).toHaveBeenCalledWith({ email: TOKENS.email, fullName: "Layla Mansour" });
    expect(graph.saveMicrosoftTokens).toHaveBeenCalledWith("new-1", TOKENS);
    expect(auth.setAuthCookie).toHaveBeenCalled();
    expect(res.headers.get("location")).toBe("http://test/dashboard");
  });

  it("saves the connection for someone who already has an account", async () => {
    db.user.findUnique.mockResolvedValue({
      id: "u-1", email: "layla@securemaxtech.com", fullName: "Layla", role: "ADMIN", companyId: "co", isActive: true,
    });

    await callback();

    expect(auth.createUserFromMicrosoft).not.toHaveBeenCalled();
    expect(graph.saveMicrosoftTokens).toHaveBeenCalledWith("u-1", TOKENS);
  });

  it("turns away new people without a SecureMax work address", async () => {
    db.user.findUnique.mockResolvedValue(null);
    graph.exchangeCodeForTokens.mockResolvedValue({ ...TOKENS, email: "someone@gmail.com" });

    const res = await callback();

    expect(auth.createUserFromMicrosoft).not.toHaveBeenCalled();
    expect(graph.saveMicrosoftTokens).not.toHaveBeenCalled();
    expect(res.headers.get("location")).toContain("/login?error=email_not_allowed");
  });

  it("keeps deactivated people out", async () => {
    db.user.findUnique.mockResolvedValue({
      id: "u-1", email: "layla@securemaxtech.com", fullName: "Layla", role: "ADMIN", companyId: "co", isActive: false,
    });

    const res = await callback();

    expect(graph.saveMicrosoftTokens).not.toHaveBeenCalled();
    expect(res.headers.get("location")).toContain("/login?error=account_inactive");
  });
});

describe("Microsoft approval for the whole company", () => {
  const consentCallback = (query: string) =>
    GET(new NextRequest(`http://test/api/auth/microsoft/callback?${query}`));

  it("confirms the approval when Microsoft says it was granted", async () => {
    const res = await consentCallback("admin_consent=True&tenant=t&state=consent:abc");

    expect(graph.exchangeCodeForTokens).not.toHaveBeenCalled();
    expect(res.headers.get("location")).toBe("http://test/dashboard/settings?success=microsoft_admin_consent");
  });

  it("rejects an approval whose state doesn't match", async () => {
    const res = await consentCallback("admin_consent=True&tenant=t&state=consent:other");

    expect(res.headers.get("location")).toContain("error=microsoft_admin_consent_failed");
  });
});
