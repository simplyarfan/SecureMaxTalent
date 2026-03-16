import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import prisma from "@/lib/db";
import { createSession } from "@/lib/portal-auth";
import {
  exchangeCodeForTokens,
  fetchUserInfo,
  OAuthProvider,
} from "@/lib/portal-oauth";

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

    let isNewAccount = false;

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
      // Create new account
      isNewAccount = true;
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

    // Link any existing guest applications to this account
    // This connects anonymous applications made with the same email
    if (isNewAccount) {
      try {
        // Find all guest applicants with this email
        const guestApplicants = await prisma.guestApplicant.findMany({
          where: { email: account.email.toLowerCase() },
          include: {
            application: {
              select: { id: true, jobId: true },
            },
          },
        });

        if (guestApplicants.length > 0) {
          // Get unique company IDs from guest applications
          const companyIds = [...new Set(guestApplicants.map((g) => g.companyId))];

          for (const companyId of companyIds) {
            // Find or create a Candidate profile for this company
            let candidate = await prisma.candidate.findFirst({
              where: {
                email: account.email.toLowerCase(),
                companyId,
              },
            });

            if (!candidate) {
              // Get the first guest applicant for this company to use their data
              const guestForCompany = guestApplicants.find((g) => g.companyId === companyId);

              candidate = await prisma.candidate.create({
                data: {
                  email: account.email.toLowerCase(),
                  fullName: account.fullName,
                  phone: guestForCompany?.phone || null,
                  location: guestForCompany?.location || null,
                  linkedinUrl: guestForCompany?.linkedinUrl || null,
                  portfolioUrl: guestForCompany?.portfolioUrl || null,
                  skills: (guestForCompany?.parsedData as { skills?: string[] } | null)?.skills || [],
                  companyId,
                  accountId: account.id,
                  source: "Direct",
                },
              });
            } else {
              // Link existing candidate to this account and update name to registration name
              await prisma.candidate.update({
                where: { id: candidate.id },
                data: {
                  accountId: account.id,
                  fullName: account.fullName, // Trust user's self-provided name
                },
              });
            }

            // Link all applications from guest applicants to this candidate
            const guestIdsForCompany = guestApplicants
              .filter((g) => g.companyId === companyId)
              .map((g) => g.id);

            await prisma.application.updateMany({
              where: {
                guestApplicantId: { in: guestIdsForCompany },
              },
              data: {
                candidateId: candidate.id,
                guestApplicantId: null,
              },
            });

            // Update profileSnapshot.fullName for ALL applications of this candidate
            // This is the ONLY field that can ever be changed in snapshots
            const allApplications = await prisma.application.findMany({
              where: { candidateId: candidate.id },
              select: { id: true, profileSnapshot: true },
            });

            for (const app of allApplications) {
              if (app.profileSnapshot && typeof app.profileSnapshot === "object") {
                const snapshot = app.profileSnapshot as Record<string, unknown>;
                await prisma.application.update({
                  where: { id: app.id },
                  data: {
                    profileSnapshot: {
                      ...snapshot,
                      fullName: account.fullName, // Update to registration name
                    },
                  },
                });
              }
            }
          }

          console.log(`[OAuth] Linked ${guestApplicants.length} guest application(s) to new account: ${account.email}`);
        }
      } catch (linkError) {
        // Don't fail registration if linking fails - just log it
        console.error("[OAuth] Failed to link guest applications:", linkError);
      }
    }

    // Check if this is a new OAuth user (no password set)
    const isNewOAuthUser = !account.passwordHash;

    // Create session
    await createSession({
      id: account.id,
      email: account.email,
      fullName: account.fullName,
    });

    // Get return URL from cookie if available
    const returnUrl = cookieStore.get("oauth_return_url")?.value;
    cookieStore.delete("oauth_return_url");

    // For new OAuth users, redirect to set password first
    if (isNewOAuthUser) {
      return NextResponse.redirect(new URL("/portal/set-password", request.url));
    }

    // Redirect to return URL or portal dashboard
    const redirectUrl = returnUrl && returnUrl.startsWith("/")
      ? returnUrl
      : "/portal";

    return NextResponse.redirect(new URL(redirectUrl, request.url));
  } catch (error) {
    console.error("OAuth callback error:", error);
    return NextResponse.redirect(
      new URL("/portal/login?error=oauth_failed", request.url)
    );
  }
}
