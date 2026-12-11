/**
 * Candidate Portal Authentication (Careers App)
 *
 * Uses shared auth utilities from @apex-talent/auth.
 * This file provides the integration with Next.js cookies and Prisma.
 */

import { cookies } from "next/headers";
import prisma from "./db";
import {
  createJWT,
  verifyJWT,
  hashPassword,
  verifyPassword,
  validatePassword,
  validateEmail,
  generateSecureToken,
  PORTAL_AUTH_COOKIE,
  type PortalSessionPayload,
  validateJWTSecret,
} from "@apex-talent/auth";

// ============================================
// Configuration
// ============================================

function getJWTSecret(): string {
  return validateJWTSecret(
    process.env.PORTAL_JWT_SECRET,
    "PORTAL_JWT_SECRET"
  );
}

// ============================================
// Types
// ============================================

export interface PortalSession extends PortalSessionPayload {
  [key: string]: unknown;
}

// ============================================
// Password Operations (Re-exports)
// ============================================

export { hashPassword, verifyPassword, validatePassword, validateEmail };

// ============================================
// JWT Token Operations
// ============================================

export async function createToken(payload: PortalSession): Promise<string> {
  return createJWT(payload, {
    secret: getJWTSecret(),
    expiresIn: "7d",
  });
}

export async function verifyToken(token: string): Promise<PortalSession | null> {
  return verifyJWT<PortalSession>(token, { secret: getJWTSecret() });
}

// ============================================
// Session Management
// ============================================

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
  cookieStore.set(PORTAL_AUTH_COOKIE.name, token, PORTAL_AUTH_COOKIE);

  // Update last login
  await prisma.candidateAccount.update({
    where: { id: account.id },
    data: { lastLoginAt: new Date() },
  });

  return token;
}

/** Whole seconds now, so a session issued in this same second still counts as new. */
export function sessionCutoff(): Date {
  return new Date(Math.floor(Date.now() / 1000) * 1000);
}

/** True when a session was issued before the account's sign-out-everywhere time. */
export function issuedBefore(iat: number | undefined, validFrom: Date | null): boolean {
  if (!validFrom) return false;
  return (iat ?? 0) < Math.floor(validFrom.getTime() / 1000);
}

export async function getSession(): Promise<PortalSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(PORTAL_AUTH_COOKIE.name)?.value;

  if (!token) return null;

  const session = await verifyToken(token);
  if (!session) return null;

  // A deleted account, or a session from before a password reset, is signed out
  const account = await prisma.candidateAccount.findUnique({
    where: { id: session.accountId },
    select: { sessionsValidFrom: true },
  });
  if (!account) return null;
  if (issuedBefore(typeof session.iat === "number" ? session.iat : undefined, account.sessionsValidFrom)) return null;

  return session;
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(PORTAL_AUTH_COOKIE.name);
}

// ============================================
// Account Operations
// ============================================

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
      // Profile fields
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

// ============================================
// Token Generation
// ============================================

export function generateToken(): string {
  return generateSecureToken(32);
}

// ============================================
// Applied Jobs Helper
// ============================================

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
