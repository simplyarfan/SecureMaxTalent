import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { uploadFile } from "@/lib/onedrive";

// POST /api/auth/avatar - Upload avatar
export async function POST(request: NextRequest) {
  try {
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("avatar") as File | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: "No file provided" },
        { status: 400 }
      );
    }

    // Validate file type
    const allowedTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { success: false, error: "Invalid file type. Only JPEG, PNG, GIF, and WebP are allowed." },
        { status: 400 }
      );
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, error: "File too large. Maximum size is 5MB." },
        { status: 400 }
      );
    }

    // Upload to OneDrive with a fixed name per user so re-uploads replace the previous file
    const ext = file.type.split("/")[1] || "jpg";
    const fileName = `avatar-${authUser.id}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const uploadResult = await uploadFile(
      buffer,
      fileName,
      "/Avatars",
      file.type
    );

    // Update user's avatar URL in database
    const updatedUser = await prisma.user.update({
      where: { id: authUser.id },
      data: { avatarUrl: uploadResult.downloadUrl },
      select: {
        id: true,
        fullName: true,
        email: true,
        avatarUrl: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Avatar uploaded successfully",
      data: updatedUser,
    });
  } catch (error) {
    console.error("Error uploading avatar:", error);
    return NextResponse.json(
      { success: false, error: "Failed to upload avatar" },
      { status: 500 }
    );
  }
}

// DELETE /api/auth/avatar - Remove avatar
export async function DELETE() {
  try {
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Clear avatar URL in database (OneDrive file persists but isn't referenced)
    const updatedUser = await prisma.user.update({
      where: { id: authUser.id },
      data: { avatarUrl: null },
      select: {
        id: true,
        fullName: true,
        email: true,
        avatarUrl: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Avatar removed successfully",
      data: updatedUser,
    });
  } catch (error) {
    console.error("Error removing avatar:", error);
    return NextResponse.json(
      { success: false, error: "Failed to remove avatar" },
      { status: 500 }
    );
  }
}
