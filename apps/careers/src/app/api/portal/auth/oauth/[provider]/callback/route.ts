import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/db";
import { createSession } from "@/lib/portal-auth";
import { carryOverGuestCv, carryOverGuestDetails } from "@/lib/guest-carry-over";
import { linkGuestApplications } from "@/lib/link-guest-applications";
import {
  exchangeCodeForTokens,
  fetchUserInfo,
  OAuthProvider,
} from "@/lib/portal-oauth";
import { safeReturnPath } from "@/lib/safe-return";

// GET /api/portal/auth/oauth/[provider]/callback - Handle OAuth callback
export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  try {
    const { provider } = await params;
    const { searchParams } = new URL(request.url);
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const error = searchParams.get("error");

    // Handle OAuth errors
    if (error) {
      console.error(`OAuth error from ${provider}:`, error);
      return NextResponse.redirect(
        new URL(`/portal/login?error=${encodeURIComponent(error)}`, request.url)
      );
    }

    // Validate required parameters
    if (!code || !state) {
      return NextResponse.redirect(
        new URL("/portal/login?error=missing_params", request.url)
      );
    }

    // Validate provider
    if (provider !== "google" && provider !== "microsoft") {
      return NextResponse.redirect(
        new URL("/portal/login?error=invalid_provider", request.url)
      );
    }

    // Verify state token
    const cookieStore = await cookies();
    const storedState = cookieStore.get("oauth_state")?.value;

    if (!storedState || storedState !== state) {
      return NextResponse.redirect(
        new URL("/portal/login?error=invalid_state", request.url)
      );
    }

    // Clear state cookie
    cookieStore.delete("oauth_state");

    // Exchange code for tokens
    const { accessToken } = await exchangeCodeForTokens(
      provider as OAuthProvider,
      code
    );

    // Fetch user info from provider
    const userInfo = await fetchUserInfo(provider as OAuthProvider, accessToken);

    if (!userInfo.email) {
      return NextResponse.redirect(
        new URL("/portal/login?error=no_email", request.url)
      );
    }

    // Find or create candidate account
    let isNewAccount = false;
    let account = await prisma.candidateAccount.findFirst({
      where: {
        OR: [
          { email: userInfo.email },
          {
            oauthProvider: provider,
            oauthProviderId: userInfo.id,
          },
        ],
      },
    });


    if (account) {
      // Update OAuth info if not already set (linking existing account)
      if (!account.oauthProvider) {
        account = await prisma.candidateAccount.update({
          where: { id: account.id },
          data: {
            oauthProvider: provider,
            oauthProviderId: userInfo.id,
            // Update avatar if not set
            ...(userInfo.picture && !account.avatarUrl && { avatarUrl: userInfo.picture }),
            // Email is verified through OAuth
            isEmailVerified: true,
            emailVerifiedAt: new Date(),
          },
        });
      }
    } else {
      isNewAccount = true;
      // Create new account
      account = await prisma.candidateAccount.create({
        data: {
          email: userInfo.email,
          fullName: userInfo.name,
          oauthProvider: provider,
          oauthProviderId: userInfo.id,
          avatarUrl: userInfo.picture || null,
          isEmailVerified: true, // OAuth email is verified
          emailVerifiedAt: new Date(),
          // No password for OAuth-only accounts
          passwordHash: null,
        },
      });
    }

    // Applications they made before having an account show up in their portal
    await linkGuestApplications(account);
    // ...and what they gave us then fills the gaps in their profile
    await carryOverGuestDetails(account.id);
    if (isNewAccount) await carryOverGuestCv(account.id);

    // Accounts sign in with an emailed code or Google/Microsoft, never a password,
    // so there's no "set a password" step after the first OAuth sign-in.

    // Create session
    await createSession({
      id: account.id,
      email: account.email,
      fullName: account.fullName,
    });

    // Get return URL from cookie if available
    const returnUrl = cookieStore.get("oauth_return_url")?.value;
    cookieStore.delete("oauth_return_url");

    // Redirect to return URL or portal dashboard
    const redirectUrl = safeReturnPath(returnUrl);

    return NextResponse.redirect(new URL(redirectUrl, request.url));
  } catch (error) {
    console.error("OAuth callback error:", error);
    return NextResponse.redirect(
      new URL("/portal/login?error=oauth_failed", request.url)
    );
  }
}
