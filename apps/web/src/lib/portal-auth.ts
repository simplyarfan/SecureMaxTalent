/**
 * Candidate Portal Authentication (Web App)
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

const JWT_SECRET = validateJWTSecret(
  process.env.PORTAL_JWT_SECRET,
  "PORTAL_JWT_SECRET"
);

// ============================================
// Types
// ============================================

export interface PortalSession extends PortalSessionPayload {}

// ============================================
// Password Operations (Re-exports)
// ============================================

export { hashPassword, verifyPassword, validatePassword, validateEmail };

// ============================================
// JWT Token Operations
// ============================================

export async function createToken(payload: PortalSession): Promise<string> {
  return createJWT(payload, {
    secret: JWT_SECRET,
    expiresIn: "7d",
  });
}

export async function verifyToken(token: string): Promise<PortalSession | null> {
  return verifyJWT<PortalSession>(token, { secret: JWT_SECRET });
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

export async function getSession(): Promise<PortalSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(PORTAL_AUTH_COOKIE.name)?.value;

  if (!token) return null;

  return verifyToken(token);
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
