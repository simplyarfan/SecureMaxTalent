import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { exchangeCodeForTokens, saveMicrosoftTokens } from "@/lib/microsoft-graph";
import { generateToken, setAuthCookie } from "@/lib/auth";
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

      if (existingUser) {
        if (!existingUser.isActive) {
          return NextResponse.redirect(
            new URL("/login?error=account_inactive", process.env.NEXT_PUBLIC_APP_URL)
          );
        }

        // Save Microsoft tokens for existing user
        await saveMicrosoftTokens(existingUser.id, tokens);

        // Generate JWT and set auth cookie (includes fullName for zero-DB auth)
        const jwtToken = await generateToken({
          userId: existingUser.id,
          email: existingUser.email,
          role: existingUser.role,
          companyId: existingUser.companyId,
          fullName: existingUser.fullName,
        });
        await setAuthCookie(jwtToken);

        const response = NextResponse.redirect(
          new URL("/dashboard", process.env.NEXT_PUBLIC_APP_URL)
        );
        response.cookies.delete("oauth_state");
        return response;
      } else {
        // User doesn't exist - redirect to registration with prefilled email
        const response = NextResponse.redirect(
          new URL(
            `/register?email=${encodeURIComponent(tokens.email)}&provider=microsoft`,
            process.env.NEXT_PUBLIC_APP_URL
          )
        );
        response.cookies.delete("oauth_state");
        return response;
      }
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
