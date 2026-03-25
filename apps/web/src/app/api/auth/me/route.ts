import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser, generateToken, setAuthCookie, clearAuthCookie, getAuthToken } from "@/lib/auth";

const DEMO_SWITCH_ENABLED = process.env.ENABLE_DEMO_USER_SWITCH === "true";
const DEMO_SWITCH_SECRET = process.env.DEMO_USER_SWITCH_SECRET;

// GET /api/auth/me - Get current authenticated user
export async function GET() {
  try {
    const authUser = await getCurrentUser();

    if (!authUser) {
      const token = await getAuthToken();
      if (token) {
        // Token exists but user doesn't - user was likely deleted/deactivated
        // Clear the invalid cookie and signal force logout
        await clearAuthCookie();
        return NextResponse.json(
          { success: false, error: "Not authenticated", forceLogout: true },
          { status: 401 }
        );
      }

      // No token at all - user simply isn't logged in (e.g. on public pages)
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        id: authUser.id,
        fullName: authUser.fullName,
        email: authUser.email,
        role: authUser.role,
        avatarUrl: authUser.avatarUrl,
        companyId: authUser.companyId,
        emailVerified: authUser.emailVerified,
        microsoftConnected: authUser.microsoftConnected,
        microsoftEmail: authUser.microsoftEmail,
      },
    });
  } catch (error) {
    console.error("Error fetching current user:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch user" },
      { status: 500 }
    );
  }
}

// POST /api/auth/me - Switch demo user (kept for backward compatibility)
export async function POST(request: NextRequest) {
  try {
    // Demo switching is never allowed in production, and is opt-in elsewhere.
    if (process.env.NODE_ENV === "production" || !DEMO_SWITCH_ENABLED) {
      return NextResponse.json(
        { success: false, error: "Not found" },
        { status: 404 }
      );
    }

    const actor = await getCurrentUser();
    if (!actor || actor.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    if (!DEMO_SWITCH_SECRET) {
      return NextResponse.json(
        { success: false, error: "Demo switch is not configured" },
        { status: 503 }
      );
    }

    const providedSecret = request.headers.get("x-demo-switch-secret");
    if (providedSecret !== DEMO_SWITCH_SECRET) {
      return NextResponse.json(
        { success: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { userId } = body;

    if (!userId) {
      return NextResponse.json(
        { success: false, error: "User ID is required" },
        { status: 400 }
      );
    }

    // Verify user exists
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        avatarUrl: true,
        companyId: true,
      },
    });

    if (!user) {
      return NextResponse.json(
        { success: false, error: "User not found" },
        { status: 404 }
      );
    }

    // Generate proper JWT token for the user (includes fullName for zero-DB auth)
    const token = await generateToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
      fullName: user.fullName,
    });
    await setAuthCookie(token);

    // Also set demo cookie for backward compatibility
    const response = NextResponse.json({ success: true, data: user });
    response.cookies.set("demo_user_id", userId, {
      httpOnly: true,
      secure: process.env.NODE_ENV !== "development",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    return response;
  } catch (error) {
    console.error("Error switching user:", error);
    return NextResponse.json(
      { success: false, error: "Failed to switch user" },
      { status: 500 }
    );
  }
}
