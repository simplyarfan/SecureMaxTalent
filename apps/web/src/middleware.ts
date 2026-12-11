import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

// Routes that don't require authentication
const publicRoutes = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/careers",
  "/api/careers",
  "/api/auth/login",
  "/api/auth/logout", // Must always work, even with a broken or expired cookie
  "/api/auth/register",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/verify-email",
  "/api/auth/resend-verification",
  "/api/auth/microsoft/connect",
  "/api/auth/microsoft/login",
  "/api/auth/microsoft/callback",
  "/api/auth/me", // Allow checking auth status without being authenticated
  "/api/files", // Files API handles its own auth (supports both auth token and candidate sessions)
  "/api/error-report", // Error reporting from frontend (no auth needed)
  "/api/warmup", // DB connection warmup (no auth needed)
  "/api/version", // Which release is live, for the new-version prompt
  "/api/internal", // Server-to-server calls from the careers site, checked against INTERNAL_API_SECRET
];

// Routes that should always be accessible (static files, etc.)
const alwaysAllowed = [
  "/_next",
  "/favicon.ico",
  "/images",
  "/fonts",
];

// Validate JWT token (Edge-compatible using jose)
async function validateToken(token: string): Promise<boolean> {
  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) return false;
    const secretKey = new TextEncoder().encode(secret);
    await jwtVerify(token, secretKey);
    return true;
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Always allow static files and assets
  if (alwaysAllowed.some((route) => pathname.startsWith(route))) {
    return NextResponse.next();
  }

  // Allow public routes
  if (publicRoutes.some((route) => pathname.startsWith(route))) {
    return NextResponse.next();
  }

  // Check for auth token
  const authToken = request.cookies.get("auth_token")?.value;

  // For dashboard routes, require authentication
  if (pathname.startsWith("/dashboard") || pathname.startsWith("/api")) {
    if (!authToken) {
      // For API routes, return 401
      if (pathname.startsWith("/api")) {
        return NextResponse.json(
          { success: false, error: "Unauthorized" },
          { status: 401 }
        );
      }

      // For page routes, redirect to login
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }

    // Validate JWT - not just cookie presence
    const isValid = await validateToken(authToken);
    if (!isValid) {
      // Clear the invalid cookie
      const response = pathname.startsWith("/api")
        ? NextResponse.json(
            { success: false, error: "Invalid or expired token" },
            { status: 401 }
          )
        : NextResponse.redirect(new URL("/login", request.url));
      response.cookies.delete("auth_token");
      return response;
    }
  }

  // Redirect authenticated users away from auth pages
  if (authToken && (pathname === "/login" || pathname === "/register")) {
    const isValid = await validateToken(authToken);
    if (isValid) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    // If token is invalid, clear it and let them stay on auth page
    const response = NextResponse.next();
    response.cookies.delete("auth_token");
    return response;
  }

  // Redirect root to dashboard
  if (pathname === "/") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
