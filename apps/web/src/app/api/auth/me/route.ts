import { NextResponse } from "next/server";
import { getCurrentUser, clearAuthCookie, getAuthToken } from "@/lib/auth";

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
