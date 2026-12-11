import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { PORTAL_AUTH_COOKIE } from "@apex-talent/auth/session";

/**
 * Careers Portal Middleware
 *
 * Handles authentication for the candidate portal:
 * - Public routes: Job listings, company pages, guest applications
 * - Protected routes: Candidate dashboard, application history, profile
 */

// Public routes that don't require authentication
const publicRoutes = [
  "/",
  "/jobs",
  "/legal",
  "/portal/login",
  "/portal/register",
  "/portal/forgot-password",
  "/portal/reset-password",
  "/portal/verify-email",
  "/api/health",
  "/api/version", // Which release is live, for the new-version prompt
  "/api/careers", // Job listings, CV validation and applications (signed-in or guest)
  "/api/portal/auth/code", // Emailed sign-in code (send and verify)
  "/api/portal/auth/logout",
  "/api/portal/auth/forgot-password",
  "/api/portal/auth/reset-password",
  "/api/portal/auth/verify-email",
  "/api/portal/auth/oauth", // OAuth login flow (Google, Microsoft)
  "/api/portal/auth/session", // Sign-in check for public pages (always 200)
];

// Static files and assets - always allowed
const alwaysAllowed = [
  "/_next",
  "/favicon.ico",
  "/images",
  "/brand",
  "/fonts",
  "/robots.txt",
  "/sitemap.xml",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const portalToken = request.cookies.get(PORTAL_AUTH_COOKIE.name)?.value;

  // Always allow static files and assets
  if (alwaysAllowed.some((route) => pathname.startsWith(route))) {
    return NextResponse.next();
  }

  // Allow public routes (exact match or prefix match)
  const isPublicRoute = publicRoutes.some((route) => {
    if (route === "/") {
      return pathname === "/";
    }
    return pathname === route || pathname.startsWith(route + "/");
  });

  if (portalToken && (pathname === "/portal/login" || pathname === "/portal/register")) {
    return NextResponse.redirect(new URL("/portal", request.url));
  }

  if (isPublicRoute) {
    return NextResponse.next();
  }

  // Protected portal routes require authentication
  if (pathname.startsWith("/portal")) {
    if (!portalToken) {
      // Redirect to portal login with return URL
      const loginUrl = new URL("/portal/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Protected API routes return 401 if not authenticated
  if (pathname.startsWith("/api/portal")) {
    if (!portalToken) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - Public assets
     */
    "/((?!_next/static|_next/image|favicon.ico|images|fonts).*)",
  ],
};
