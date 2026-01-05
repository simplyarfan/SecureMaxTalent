import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export async function POST() {
  try {
    const cookieStore = await cookies();

    // Clear auth token
    cookieStore.delete("auth_token");

    // Clear demo user cookie for backward compatibility cleanup
    cookieStore.delete("demo_user_id");

    const response = NextResponse.json({
      success: true,
      message: "Logged out successfully",
    });

    // Also set cookies to expire in the response
    response.cookies.set("auth_token", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 0,
    });
    response.cookies.set("demo_user_id", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 0,
    });

    return response;
  } catch (error) {
    console.error("Logout error:", error);
    return NextResponse.json(
      { success: false, error: "An unexpected error occurred" },
      { status: 500 }
    );
  }
}
