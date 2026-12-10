import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getAuthorizationUrl,
  generateStateToken,
  isOAuthConfigured,
  OAuthProvider,
} from "@/lib/portal-oauth";
import { safeReturnPath } from "@/lib/safe-return";

// GET /api/portal/auth/oauth/[provider] - Initiate OAuth flow
export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  try {
    const { provider } = await params;
    const { searchParams } = new URL(request.url);
    const returnUrl = safeReturnPath(searchParams.get("returnUrl"), "");

    // Validate provider
    if (provider !== "google" && provider !== "microsoft") {
      return NextResponse.json(
        { success: false, error: "Invalid OAuth provider" },
        { status: 400 }
      );
    }

    // Check if OAuth is configured
    if (!isOAuthConfigured(provider as OAuthProvider)) {
      return NextResponse.json(
        { success: false, error: `${provider} OAuth is not configured` },
        { status: 501 }
      );
    }

    // Generate state token for CSRF protection
    const state = generateStateToken();

    // Store state and returnUrl in cookies for verification in callback
    const cookieStore = await cookies();
    cookieStore.set("oauth_state", state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 10, // 10 minutes
    });

    // Store returnUrl if provided
    if (returnUrl) {
      cookieStore.set("oauth_return_url", returnUrl, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 10, // 10 minutes
      });
    }

    // Generate authorization URL and redirect
    const authUrl = getAuthorizationUrl(provider as OAuthProvider, state);

    return NextResponse.redirect(authUrl);
  } catch (error) {
    console.error("OAuth initiation error:", error);
    return NextResponse.redirect(
      new URL("/portal/login?error=oauth_failed", request.url)
    );
  }
}
