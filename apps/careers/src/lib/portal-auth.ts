import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import prisma from "./db";

if (!process.env.PORTAL_JWT_SECRET) {
  throw new Error("PORTAL_JWT_SECRET environment variable is required");
}
const JWT_SECRET = new TextEncoder().encode(process.env.PORTAL_JWT_SECRET);

const COOKIE_NAME = "portal_session";
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 7, // 7 days
};

export interface PortalSession {
  accountId: string;
  email: string;
  fullName: string;
  [key: string]: unknown; // Required for JWTPayload compatibility
}

// Password hashing
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  hashedPassword: string
): Promise<boolean> {
  return bcrypt.compare(password, hashedPassword);
}

// JWT Token generation
export async function createToken(payload: PortalSession): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(JWT_SECRET);
}

export async function verifyToken(token: string): Promise<PortalSession | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as PortalSession;
  } catch {
    return null;
  }
}

// Session management
export async function createSession(account: {
  id: string;
  email: string;
  fullName: string;
}): Promise<string> {
  const token = await createToken({
    accountId: account.id,
    email: account.email,
    fullName: account.fullName,
  });

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, COOKIE_OPTIONS);

  // Update last login
  await prisma.candidateAccount.update({
    where: { id: account.id },
    data: { lastLoginAt: new Date() },
  });

  return token;
}

export async function getSession(): Promise<PortalSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (!token) return null;

  return verifyToken(token);
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

// Get current candidate account
export async function getCurrentAccount() {
  const session = await getSession();
  if (!session) return null;

  const account = await prisma.candidateAccount.findUnique({
    where: { id: session.accountId },
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      avatarUrl: true,
      isEmailVerified: true,
      createdAt: true,
      // Profile fields from CV parsing
      location: true,
      linkedinUrl: true,
      portfolioUrl: true,
      summary: true,
      currentTitle: true,
      currentCompany: true,
      experienceYears: true,
      skills: true,
      resumeUrl: true,
      resumeFileName: true,
    },
  });

  return account;
}

// Generate verification/reset tokens
export function generateToken(): string {
  return crypto.randomUUID() + crypto.randomUUID().replace(/-/g, "");
}

// Validate password strength
export function validatePassword(password: string): { valid: boolean; error?: string } {
  if (password.length < 8) {
    return { valid: false, error: "Password must be at least 8 characters long" };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: "Password must contain at least one uppercase letter" };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: "Password must contain at least one lowercase letter" };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, error: "Password must contain at least one number" };
  }
  return { valid: true };
}

// Validate email format
export function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

// Get applied job IDs for the current user (for server-side rendering)
export async function getAppliedJobIds(): Promise<string[]> {
  const session = await getSession();
  if (!session) return [];

  const candidates = await prisma.candidate.findMany({
    where: { accountId: session.accountId },
    select: { id: true },
  });

  if (candidates.length === 0) return [];

  const applications = await prisma.application.findMany({
    where: {
      candidateId: { in: candidates.map((c) => c.id) },
    },
    select: {
      job: { select: { id: true } },
    },
  });

  return applications.map((app) => app.job.id);
}
