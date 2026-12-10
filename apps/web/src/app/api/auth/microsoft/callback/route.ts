import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { exchangeCodeForTokens, saveMicrosoftTokens } from "@/lib/microsoft-graph";
import { generateToken, setAuthCookie, createUserFromMicrosoft, isStaffEmail } from "@/lib/auth";
import prisma from "@/lib/db";

// GET /api/auth/microsoft/callback - Handle Microsoft OAuth callback
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const code = searchParams.get("code");
    const stateParam = searchParams.get("state");
    const error = searchParams.get("error");
    const errorDescription = searchParams.get("error_description");

    // Handle OAuth errors
    if (error) {
      console.error("Microsoft OAuth error:", error, errorDescription);
      return NextResponse.redirect(
        new URL(
          `/dashboard/settings?error=${encodeURIComponent(errorDescription || error)}`,
          process.env.NEXT_PUBLIC_APP_URL
        )
      );
    }

    // Admin approval for the whole organisation comes back with admin_consent instead of a code
    if (stateParam?.startsWith("consent:")) {
      const storedConsentState = (await cookies()).get("oauth_state")?.value?.split(":")[0];
      const approved =
        searchParams.get("admin_consent")?.toLowerCase() === "true" &&
        !!storedConsentState &&
        stateParam === `consent:${storedConsentState}`;
      const response = NextResponse.redirect(
        new URL(
          approved
            ? "/dashboard/settings?success=microsoft_admin_consent"
            : "/dashboard/settings?error=microsoft_admin_consent_failed",
          process.env.NEXT_PUBLIC_APP_URL
        )
      );
      response.cookies.delete("oauth_state");
      return response;
    }

    if (!code || !stateParam) {
      return NextResponse.redirect(
        new URL("/dashboard/settings?error=missing_params", process.env.NEXT_PUBLIC_APP_URL)
      );
    }

    // Parse state to determine mode and verify CSRF
    const [mode, state] = stateParam.split(":");
    const cookieStore = await cookies();
    const storedState = cookieStore.get("oauth_state")?.value;

    // Sign-in problems go back to the login page, connection problems to Settings
    const errorPage = mode === "login" ? "/login" : "/dashboard/settings";

    if (!storedState) {
      return NextResponse.redirect(
        new URL(`${errorPage}?error=microsoft_login_failed`, process.env.NEXT_PUBLIC_APP_URL)
      );
    }

    const [expectedState, userId] = storedState.split(":");

    if (state !== expectedState) {
      return NextResponse.redirect(
        new URL(`${errorPage}?error=microsoft_login_failed`, process.env.NEXT_PUBLIC_APP_URL)
      );
    }

    // Exchange code for tokens
    const tokens = await exchangeCodeForTokens(code);

    if (mode === "connect") {
      // Connection mode: save tokens for existing user
      if (!userId) {
        return NextResponse.redirect(
          new URL("/dashboard/settings?error=user_not_found", process.env.NEXT_PUBLIC_APP_URL)
        );
      }

      await saveMicrosoftTokens(userId, tokens);

      // Clear state cookie
      const response = NextResponse.redirect(
        new URL("/dashboard/settings?success=microsoft_connected", process.env.NEXT_PUBLIC_APP_URL)
      );
      response.cookies.delete("oauth_state");
      return response;
    } else if (mode === "login") {
      // Login mode: find or create user
      const existingUser = await prisma.user.findUnique({
        where: { email: tokens.email.toLowerCase() },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          companyId: true,
          isActive: true,
        },
      });

      if (existingUser && !existingUser.isActive) {
        return NextResponse.redirect(
          new URL("/login?error=account_inactive", process.env.NEXT_PUBLIC_APP_URL)
        );
      }

      // Only SecureMax work addresses can create an account
      if (!existingUser && !isStaffEmail(tokens.email)) {
        const response = NextResponse.redirect(
          new URL("/login?error=email_not_allowed", process.env.NEXT_PUBLIC_APP_URL)
        );
        response.cookies.delete("oauth_state");
        return response;
      }

      // First Microsoft sign-in makes the account. Either way the Microsoft connection
      // (email, calendar, Teams) is saved now, so nobody has to connect it again in Settings.
      const user =
        existingUser ??
        (await createUserFromMicrosoft({
          email: tokens.email,
          fullName: tokens.name?.trim() || tokens.email.split("@")[0],
        }));

      await saveMicrosoftTokens(user.id, tokens);

      // Generate JWT and set auth cookie (includes fullName for zero-DB auth)
      const remember = cookieStore.get("oauth_remember")?.value === "1";
      const jwtToken = await generateToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        companyId: user.companyId,
        fullName: user.fullName,
      }, { remember });
      await setAuthCookie(jwtToken, remember);

      const response = NextResponse.redirect(new URL("/dashboard", process.env.NEXT_PUBLIC_APP_URL));
      response.cookies.delete("oauth_state");
      response.cookies.delete("oauth_remember");
      return response;
    }

    // Unknown mode
    return NextResponse.redirect(
      new URL("/dashboard/settings?error=unknown_mode", process.env.NEXT_PUBLIC_APP_URL)
    );
  } catch (error) {
    console.error("Microsoft callback error:", error);
    return NextResponse.redirect(
      new URL("/dashboard/settings?error=callback_failed", process.env.NEXT_PUBLIC_APP_URL)
    );
  }
}
