import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser, generateToken, setAuthCookie, clearAuthCookie, getAuthToken, verifyToken } from "@/lib/auth";

// GET /api/auth/me - Get current authenticated user
export async function GET() {
  try {
    const authUser = await getCurrentUser();

    if (!authUser) {
      // User is not authenticated or was deleted/deactivated
      // Clear the auth cookie to force logout
      const token = await getAuthToken();
      if (token) {
        // Token exists but user doesn't - user was likely deleted
        // Clear the invalid cookie
        await clearAuthCookie();
      }

      return NextResponse.json(
        { success: false, error: "Not authenticated", forceLogout: true },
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

    // Generate proper JWT token for the user
    const token = generateToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    });
    await setAuthCookie(token);

    // Also set demo cookie for backward compatibility
    const response = NextResponse.json({ success: true, data: user });
    response.cookies.set("demo_user_id", userId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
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
