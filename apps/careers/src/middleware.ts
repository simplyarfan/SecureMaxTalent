import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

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
  "/companies",
  "/search",
  "/portal/login",
  "/portal/register",
  "/portal/forgot-password",
  "/portal/reset-password",
  "/portal/verify-email",
  "/apply", // Guest application flow
  "/api/jobs",
  "/api/companies",
  "/api/search",
  "/api/health",
  "/api/portal/login",
  "/api/portal/register",
  "/api/portal/forgot-password",
  "/api/portal/reset-password",
  "/api/portal/verify-email",
  "/api/apply", // Guest application API
];

// Static files and assets - always allowed
const alwaysAllowed = [
  "/_next",
  "/favicon.ico",
  "/images",
  "/fonts",
  "/robots.txt",
  "/sitemap.xml",
];

// Portal session cookie name (must match portal-auth.ts)
const PORTAL_SESSION_COOKIE = "portal_session";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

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

  if (isPublicRoute) {
    return NextResponse.next();
  }

  // Check for portal session token
  const portalToken = request.cookies.get(PORTAL_SESSION_COOKIE)?.value;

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

  // Redirect authenticated candidates away from auth pages
  if (portalToken) {
    if (
      pathname === "/portal/login" ||
      pathname === "/portal/register"
    ) {
      return NextResponse.redirect(new URL("/portal/dashboard", request.url));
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
