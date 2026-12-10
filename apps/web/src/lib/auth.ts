import { cookies } from "next/headers";
import prisma from "./db";
import { sendVerificationEmail, sendPasswordResetEmail, sendWelcomeEmail, sendNewUserRegistrationNotification } from "./smtp-email";
import { memGet, memSet } from "./memory-cache";
import {
  createJWT, verifyJWT, validateJWTSecret,
  hashPassword as _hashPassword, verifyPassword,
  validatePassword as _validatePassword,
  hashToken, generateSecureToken,
  generateEmailVerificationToken, generatePasswordResetToken,
  HR_AUTH_COOKIE,
  type HRSessionPayload,
} from "@apex-talent/auth";
import type { UserRole } from "@prisma/client";

// ============================================
// Configuration
// ============================================

const JWT_EXPIRES_IN = "7d"; // 7 days

// ============================================
// Types
// ============================================

export interface JWTPayload {
  userId: string;
  email: string;
  role: string;
  companyId: string;
  fullName: string;
  iat?: number;
  exp?: number;
  [key: string]: unknown;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  companyId: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  microsoftConnected: boolean;
  microsoftEmail: string | null;
}

// ============================================
// Password Utilities
// ============================================

/**
 * Hash a password using bcrypt
 */
export async function hashPassword(password: string): Promise<string> {
  return _hashPassword(password);
}

/**
 * Compare a password with a hash
 */
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return verifyPassword(password, hash);
}

/**
 * Validate password strength
 * Maps shared package result ({error}) to local format ({message}) for backward compat
 */
export function validatePassword(password: string): { valid: boolean; message?: string } {
  const result = _validatePassword(password);
  return { valid: result.valid, message: result.error };
}

// ============================================
// JWT Utilities
// ============================================

/**
 * Generate a JWT token for a user (async, edge-compatible via jose)
 */
export async function generateToken(payload: Omit<JWTPayload, "iat" | "exp">): Promise<string> {
  const secret = validateJWTSecret(process.env.JWT_SECRET);
  return createJWT(payload as HRSessionPayload, { secret, expiresIn: JWT_EXPIRES_IN });
}

/**
 * Verify and decode a JWT token (async, edge-compatible via jose)
 */
export async function verifyToken(token: string): Promise<JWTPayload | null> {
  const secret = validateJWTSecret(process.env.JWT_SECRET);
  const result = await verifyJWT<JWTPayload>(token, { secret });
  return result;
}

/**
 * Set the auth cookie
 */
export async function setAuthCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  const { name, ...options } = HR_AUTH_COOKIE;
  cookieStore.set(name, token, options);
}

/**
 * Get the auth token from cookies
 */
export async function getAuthToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(HR_AUTH_COOKIE.name)?.value || null;
}

/**
 * Clear the auth cookie
 */
export async function clearAuthCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(HR_AUTH_COOKIE.name);
}

// ============================================
// Session Management
// ============================================

/**
 * Get the current authenticated user from the session
 * Returns null if not authenticated
 */
export async function getCurrentUser(): Promise<AuthUser | null> {
  const token = await getAuthToken();
  if (!token) return null;

  const payload = await verifyToken(token);
  if (!payload) return null;

  const cacheKey = `auth_user:${payload.userId}`;
  const cached = memGet<AuthUser>(cacheKey);
  if (cached) return cached;

  // Security-critical: always verify the live DB user is active and still matches
  // token company/role context before treating the request as authenticated.
  const dbUser = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      companyId: true,
      avatarUrl: true,
      emailVerified: true,
      microsoftConnected: true,
      microsoftEmail: true,
      isActive: true,
    },
  });

  if (!dbUser || !dbUser.isActive) return null;
  if (dbUser.companyId !== payload.companyId) return null;
  if (dbUser.role !== payload.role) return null;

  const authUser: AuthUser = {
    id: dbUser.id,
    email: dbUser.email,
    fullName: dbUser.fullName,
    role: dbUser.role,
    companyId: dbUser.companyId,
    avatarUrl: dbUser.avatarUrl,
    emailVerified: dbUser.emailVerified,
    microsoftConnected: dbUser.microsoftConnected,
    microsoftEmail: dbUser.microsoftEmail,
  };

  memSet(cacheKey, authUser, 60);
  return authUser;
}

/**
 * Generate email verification token with 24-hour expiry
 */
export function generateEmailVerifyToken(): { token: string; expires: Date } {
  return generateEmailVerificationToken();
}

/**
 * Generate password reset token with 1-hour expiry
 */
export function generateResetToken(): { token: string; expires: Date } {
  return generatePasswordResetToken();
}

// ============================================
// Authentication Actions
// ============================================

/**
 * Register a new user
 */
// Only these email domains can create a hiring team account (register page or first Microsoft sign-in).
// Comma separated, e.g. "securemaxtech.com,securemax.sa". Existing accounts are not affected.
const DEFAULT_STAFF_EMAIL_DOMAINS = "securemaxtech.com";

export function getStaffEmailDomains(): string[] {
  return (process.env.STAFF_EMAIL_DOMAINS || DEFAULT_STAFF_EMAIL_DOMAINS)
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
}

export function isStaffEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";
  return getStaffEmailDomains().includes(domain);
}

/**
 * Create a hiring team account from a first "Continue with Microsoft" sign-in.
 * Microsoft has already proved the email, so there is no password and no verification email.
 * Joins the same company the register page would use, and admins are told as they are for sign-ups.
 */
export async function createUserFromMicrosoft(data: {
  email: string;
  fullName: string;
}): Promise<{ id: string; email: string; fullName: string; role: UserRole; companyId: string }> {
  if (!isStaffEmail(data.email)) throw new Error("Email domain not allowed");
  const company = await prisma.company.findFirst({ select: { id: true } });
  if (!company) throw new Error("No company found");

  const user = await prisma.user.create({
    data: {
      email: data.email.toLowerCase(),
      fullName: data.fullName,
      companyId: company.id,
      emailVerified: true,
    },
    select: { id: true, email: true, fullName: true, role: true, companyId: true },
  });

  try {
    const admins = await prisma.user.findMany({
      where: { companyId: company.id, role: "ADMIN", isActive: true },
      select: { email: true },
    });
    const adminEmails = admins.map((admin) => admin.email);
    if (adminEmails.length > 0) {
      sendNewUserRegistrationNotification(adminEmails, user.fullName, user.email).catch((err) =>
        console.error("Failed to send admin notification:", err)
      );
    }
  } catch (notifyError) {
    console.error("Failed to notify admins:", notifyError);
  }

  return user;
}

export async function registerUser(data: {
  email: string;
  password: string;
  fullName: string;
  companyId?: string;
}): Promise<{ success: boolean; error?: string; user?: AuthUser }> {
  try {
    // Validate password
    const passwordValidation = validatePassword(data.password);
    if (!passwordValidation.valid) {
      return { success: false, error: passwordValidation.message };
    }

    if (!isStaffEmail(data.email)) {
      return { success: false, error: "Use your SecureMax work email to create an account." };
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: data.email.toLowerCase() },
    });

    if (existingUser) {
      return { success: false, error: "An account with this email already exists" };
    }

    // Get or create company
    let companyId = data.companyId;
    if (!companyId) {
      // For demo purposes, use the first company
      const company = await prisma.company.findFirst();
      if (!company) {
        return { success: false, error: "No company found. Please contact support." };
      }
      companyId = company.id;
    }

    // Hash password
    const passwordHash = await hashPassword(data.password);

    // Generate email verification token
    const { token: emailVerifyToken, expires: emailVerifyExpires } = generateEmailVerifyToken();

    // SECURITY: Hash the token before storing in database
    const hashedEmailVerifyToken = hashToken(emailVerifyToken);

    // Create user
    const user = await prisma.user.create({
      data: {
        email: data.email.toLowerCase(),
        passwordHash,
        fullName: data.fullName,
        companyId,
        emailVerifyToken: hashedEmailVerifyToken, // Store hashed token
        emailVerifyExpires,
        emailVerified: false,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        companyId: true,
        avatarUrl: true,
        emailVerified: true,
        microsoftConnected: true,
        microsoftEmail: true,
      },
    });

    // Send verification email - MUST succeed or registration fails
    try {
      await sendVerificationEmail(user.email, user.fullName, emailVerifyToken);
    } catch (emailError) {
      // Rollback: delete the user if email fails
      await prisma.user.delete({ where: { id: user.id } });
      console.error("Failed to send verification email:", emailError);
      return { success: false, error: "Failed to send verification email. Please try again." };
    }

    // Notify admins about new user registration (async, non-blocking)
    try {
      const admins = await prisma.user.findMany({
        where: { companyId, role: "ADMIN", isActive: true },
        select: { email: true },
      });
      const adminEmails = admins.map((admin) => admin.email);
      if (adminEmails.length > 0) {
        // Don't await - send in background
        sendNewUserRegistrationNotification(adminEmails, user.fullName, user.email).catch((err) =>
          console.error("Failed to send admin notification:", err)
        );
      }
    } catch (notifyError) {
      // Non-critical error - log and continue
      console.error("Failed to notify admins:", notifyError);
    }

    return {
      success: true,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        companyId: user.companyId,
        avatarUrl: user.avatarUrl,
        emailVerified: user.emailVerified,
        microsoftConnected: user.microsoftConnected,
        microsoftEmail: user.microsoftEmail,
      },
    };
  } catch (error) {
    console.error("Registration error:", error);
    return { success: false, error: "Failed to create account. Please try again." };
  }
}

/**
 * Login a user with email and password
 */
export async function loginUser(
  email: string,
  password: string
): Promise<{ success: boolean; error?: string; user?: AuthUser; token?: string }> {
  try {
    // Find user
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        fullName: true,
        role: true,
        companyId: true,
        avatarUrl: true,
        emailVerified: true,
        microsoftConnected: true,
        microsoftEmail: true,
        isActive: true,
      },
    });

    if (!user) {
      return { success: false, error: "Invalid email or password" };
    }

    if (!user.isActive) {
      return { success: false, error: "Your account has been deactivated. Please contact support." };
    }

    // Check if user has password (could be OAuth-only user)
    if (!user.passwordHash) {
      return { success: false, error: "Please sign in with Microsoft" };
    }

    // Verify password
    const isValid = await comparePassword(password, user.passwordHash);
    if (!isValid) {
      return { success: false, error: "Invalid email or password" };
    }

    // Check if email is verified
    if (!user.emailVerified) {
      return { success: false, error: "Please verify your email before signing in. Check your inbox for the verification link." };
    }

    // Generate JWT token (includes fullName for zero-DB auth checks)
    const token = await generateToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
      fullName: user.fullName,
    });

    // Set auth cookie
    await setAuthCookie(token);

    return {
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        companyId: user.companyId,
        avatarUrl: user.avatarUrl,
        emailVerified: user.emailVerified,
        microsoftConnected: user.microsoftConnected,
        microsoftEmail: user.microsoftEmail,
      },
    };
  } catch (error) {
    console.error("Login error:", error);
    return { success: false, error: "Failed to sign in. Please try again." };
  }
}

/**
 * Verify email with token
 * SECURITY: Token is hashed before comparison to prevent timing attacks
 */
export async function verifyEmail(token: string): Promise<{ success: boolean; error?: string }> {
  try {
    // Hash the incoming token for comparison
    const hashedToken = hashToken(token);

    const user = await prisma.user.findFirst({
      where: {
        emailVerifyToken: hashedToken, // Compare with hashed value
        emailVerifyExpires: { gt: new Date() },
      },
    });

    if (!user) {
      return { success: false, error: "Invalid or expired verification link" };
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerifyToken: null,
        emailVerifyExpires: null,
      },
    });

    // Send welcome email - MUST succeed or verification fails
    await sendWelcomeEmail(user.email, user.fullName);

    return { success: true };
  } catch (error) {
    console.error("Email verification error:", error);
    return { success: false, error: "Failed to verify email. Please try again." };
  }
}

/**
 * Request password reset
 * IMPORTANT: Email must be sent successfully or operation fails
 */
export async function requestPasswordReset(
  email: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    // Always return success to prevent email enumeration (if user doesn't exist)
    if (!user) {
      return { success: true };
    }

    const { token, expires } = generateResetToken();

    // SECURITY: Hash the token before storing in database
    const hashedResetToken = hashToken(token);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetToken: hashedResetToken, // Store hashed token
        resetTokenExpires: expires,
      },
    });

    // Send password reset email - MUST succeed or operation fails
    // User receives plaintext, we store hash
    await sendPasswordResetEmail(user.email, user.fullName, token);

    return { success: true };
  } catch (error) {
    console.error("Password reset request error:", error);
    return { success: false, error: "Failed to send password reset email. Please try again." };
  }
}

/**
 * Reset password with token
 * SECURITY: Token is hashed before comparison
 */
export async function resetPassword(
  token: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // Validate password
    const passwordValidation = validatePassword(newPassword);
    if (!passwordValidation.valid) {
      return { success: false, error: passwordValidation.message };
    }

    // Hash the incoming token for comparison
    const hashedToken = hashToken(token);

    const user = await prisma.user.findFirst({
      where: {
        resetToken: hashedToken, // Compare with hashed value
        resetTokenExpires: { gt: new Date() },
      },
    });

    if (!user) {
      return { success: false, error: "Invalid or expired reset link" };
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetToken: null,
        resetTokenExpires: null,
      },
    });

    return { success: true };
  } catch (error) {
    console.error("Password reset error:", error);
    return { success: false, error: "Failed to reset password. Please try again." };
  }
}
