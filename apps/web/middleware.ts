import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// CORS allowed origins - add your careers domain(s) here
const ALLOWED_ORIGINS = [
  "http://localhost:3000", // Careers app local dev
  process.env.NEXT_PUBLIC_CAREERS_URL, // Careers app production URL
].filter(Boolean);

export function middleware(request: NextRequest) {
  const origin = request.headers.get("origin");

  // Handle preflight requests
  if (request.method === "OPTIONS") {
    const response = new NextResponse(null, { status: 200 });

    if (origin && ALLOWED_ORIGINS.includes(origin)) {
      response.headers.set("Access-Control-Allow-Origin", origin);
      response.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
      response.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
      response.headers.set("Access-Control-Allow-Credentials", "true");
      response.headers.set("Access-Control-Max-Age", "86400");
    }

    return response;
  }

  // Handle actual requests
  const response = NextResponse.next();

  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Credentials", "true");
  }

  return response;
}

// Only run middleware on API routes that need CORS
export const config = {
  matcher: [
    "/api/careers/:path*",
    "/api/portal/:path*",
  ],
};
