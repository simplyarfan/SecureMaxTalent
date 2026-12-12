import { NextResponse } from "next/server";

import { getCurrentUser, signOutEverywhere } from "@/lib/auth";

/** DELETE /api/auth/sessions - signs this user out on every other device; this one stays signed in. */
export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    await signOutEverywhere(user.id, true);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Sign out other devices failed:", error);
    return NextResponse.json({ success: false, error: "Couldn't sign out other devices" }, { status: 500 });
  }
}
