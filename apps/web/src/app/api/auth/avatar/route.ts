import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { put, del } from "@vercel/blob";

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

    // Get current user to check for existing avatar
    const user = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: { avatarUrl: true },
    });

    // Delete old avatar from blob storage if exists
    if (user?.avatarUrl && user.avatarUrl.includes("blob.vercel-storage.com")) {
      try {
        await del(user.avatarUrl);
      } catch {
        // Ignore delete errors for old avatars
      }
    }

    // Upload to Vercel Blob
    const blob = await put(`avatars/${authUser.id}-${Date.now()}.${file.type.split("/")[1]}`, file, {
      access: "public",
      addRandomSuffix: true,
    });

    // Update user's avatar URL in database
    const updatedUser = await prisma.user.update({
      where: { id: authUser.id },
      data: { avatarUrl: blob.url },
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

    // Get current user's avatar URL
    const user = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: { avatarUrl: true },
    });

    // Delete from blob storage if exists
    if (user?.avatarUrl && user.avatarUrl.includes("blob.vercel-storage.com")) {
      try {
        await del(user.avatarUrl);
      } catch {
        // Ignore delete errors
      }
    }

    // Clear avatar URL in database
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
