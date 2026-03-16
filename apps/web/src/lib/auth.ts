import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import prisma from "./db";
import crypto from "crypto";
import { sendVerificationEmail, sendPasswordResetEmail, sendWelcomeEmail, sendNewUserRegistrationNotification } from "./smtp-email";
import { memGet, memSet } from "./memory-cache";

// ============================================
// Configuration
// ============================================

const JWT_EXPIRES_IN = "7d"; // 7 days
const BCRYPT_ROUNDS = 12;

// Lazy JWT_SECRET validation - only validate when actually needed
function getJWTSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET environment variable is required");
  }
  if (secret.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters for security");
  }
  return secret;
}

// ============================================
// Token Security Utilities
// ============================================

/**
 * Hash a token using SHA-256 for secure storage
 * SECURITY: Never store plaintext tokens in the database
 */
function hashTokenForStorage(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Cookie settings
const COOKIE_NAME = "auth_token";
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
  path: "/",
};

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
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

/**
 * Compare a password with a hash
 */
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Validate password strength
 * - Minimum 8 characters
 * - At least one uppercase letter
 * - At least one lowercase letter
 * - At least one number
 */
export function validatePassword(password: string): { valid: boolean; message?: string } {
  if (password.length < 8) {
    return { valid: false, message: "Password must be at least 8 characters long" };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: "Password must contain at least one uppercase letter" };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, message: "Password must contain at least one lowercase letter" };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: "Password must contain at least one number" };
  }
  return { valid: true };
}

// ============================================
// JWT Utilities
// ============================================

/**
 * Generate a JWT token for a user
 */
export function generateToken(payload: Omit<JWTPayload, "iat" | "exp">): string {
  return jwt.sign(payload, getJWTSecret(), { expiresIn: JWT_EXPIRES_IN });
}

/**
 * Verify and decode a JWT token
 */
export function verifyToken(token: string): JWTPayload | null {
  try {
    return jwt.verify(token, getJWTSecret()) as JWTPayload;
  } catch {
    return null;
  }
}

/**
 * Set the auth cookie
 */
export async function setAuthCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, COOKIE_OPTIONS);
}

/**
 * Get the auth token from cookies
 */
export async function getAuthToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(COOKIE_NAME)?.value || null;
}

/**
 * Clear the auth cookie
 */
export async function clearAuthCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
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

  const payload = verifyToken(token);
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
 * Require authentication - throws if not authenticated
 */
export async function requireAuth(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("Unauthorized");
  }
  return user;
}

// ============================================
// Token Generation Utilities
// ============================================

/**
 * Generate a random token for email verification or password reset
 */
export function generateRandomToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Generate email verification token with 24-hour expiry
 */
export function generateEmailVerifyToken(): { token: string; expires: Date } {
  const token = generateRandomToken();
  const expires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
  return { token, expires };
}

/**
 * Generate password reset token with 1-hour expiry
 */
export function generateResetToken(): { token: string; expires: Date } {
  const token = generateRandomToken();
  const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
  return { token, expires };
}

// ============================================
// Authentication Actions
// ============================================

/**
 * Register a new user
 */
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
    const hashedEmailVerifyToken = hashTokenForStorage(emailVerifyToken);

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
    const token = generateToken({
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
 * Logout the current user
 */
export async function logoutUser(): Promise<void> {
  await clearAuthCookie();
}

/**
 * Verify email with token
 * SECURITY: Token is hashed before comparison to prevent timing attacks
 */
export async function verifyEmail(token: string): Promise<{ success: boolean; error?: string }> {
  try {
    // Hash the incoming token for comparison
    const hashedToken = hashTokenForStorage(token);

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
    const hashedResetToken = hashTokenForStorage(token);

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
    const hashedToken = hashTokenForStorage(token);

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
