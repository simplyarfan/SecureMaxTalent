import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser, createInviteToken, isStaffEmail } from "@/lib/auth";
import { sendTeamInvitationEmail } from "@/lib/smtp-email";

// POST /api/admin/team/invite - Invite a new team member
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json({ success: false, error: "Admin access required" }, { status: 403 });
    }

    const body = await request.json();
    const { email, fullName, role } = body;

    // Validate required fields
    if (!email || !fullName || !role) {
      return NextResponse.json(
        { success: false, error: "Email, full name, and role are required" },
        { status: 400 }
      );
    }

    // Validate role
    const validRoles = ["ADMIN", "RECRUITER", "HIRING_MANAGER"];
    if (!validRoles.includes(role)) {
      return NextResponse.json({ success: false, error: "Invalid role" }, { status: 400 });
    }

    // Same rule as self sign-up: only work email addresses join the hiring team
    if (!isStaffEmail(email)) {
      return NextResponse.json(
        { success: false, error: "Invite people with their SecureMax work email." },
        { status: 400 }
      );
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingUser) {
      return NextResponse.json(
        { success: false, error: "A user with this email already exists" },
        { status: 409 }
      );
    }

    // Create user in transaction
    const result = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email: email.toLowerCase(),
          fullName,
          role,
          // No password yet: they choose one from the invite link
          companyId: user.companyId,
          isActive: true,
          emailVerified: false,
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      });

      // Log activity
      await tx.activity.create({
        data: {
          entityType: "user",
          entityId: newUser.id,
          action: "USER_INVITED",
          userId: user.id,
          metadata: {
            email: email.toLowerCase(),
            role,
            invitedBy: user.id,
          },
        },
      });

      return newUser;
    });

    // Send the invite with a one-time "set your password" link
    const company = await prisma.company.findUnique({
      where: { id: user.companyId },
      select: { name: true },
    });

    let emailSent = true;
    try {
      const token = await createInviteToken(result.id);
      await sendTeamInvitationEmail(email.toLowerCase(), fullName, token, company?.name || "SecureMax");
    } catch (emailError) {
      console.error("Failed to send invitation email:", emailError);
      // The account exists; they can still get in with Forgot password
      emailSent = false;
    }

    return NextResponse.json({
      success: true,
      data: result,
      emailSent,
    });
  } catch (error) {
    console.error("Error inviting team member:", error);
    return NextResponse.json(
      { success: false, error: "Failed to invite team member" },
      { status: 500 }
    );
  }
}
