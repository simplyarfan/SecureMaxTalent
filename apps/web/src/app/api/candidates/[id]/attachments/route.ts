import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { put } from "@vercel/blob";
import { getCurrentUser } from "@/lib/auth";

const MAX_ATTACHMENTS = 5;

// POST /api/candidates/[id]/attachments - Upload attachment
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Authenticate user
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id: candidateId } = await params;

    // Check if candidate exists AND belongs to user's company
    const candidate = await prisma.candidate.findFirst({
      where: {
        id: candidateId,
        companyId: authUser.companyId  // Ensure same company
      },
      include: { attachments: true },
    });

    if (!candidate) {
      return NextResponse.json(
        { success: false, error: "Candidate not found" },
        { status: 404 }
      );
    }

    // Check attachment limit
    if (candidate.attachments.length >= MAX_ATTACHMENTS) {
      return NextResponse.json(
        { success: false, error: `Maximum ${MAX_ATTACHMENTS} attachments allowed per candidate` },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: "No file provided" },
        { status: 400 }
      );
    }

    // Check file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, error: "File size must be less than 10MB" },
        { status: 400 }
      );
    }

    // Upload to Vercel Blob
    const timestamp = Date.now();
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
    const storagePath = `attachments/${candidateId}/${timestamp}-${sanitizedName}`;

    const blob = await put(storagePath, file, {
      access: "public",
      contentType: file.type,
    });

    // Create attachment record
    const attachment = await prisma.attachment.create({
      data: {
        candidateId,
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        fileUrl: blob.url,
        storagePath,
      },
    });

    return NextResponse.json({ success: true, data: attachment });
  } catch (error) {
    console.error("Error uploading attachment:", error);
    return NextResponse.json(
      { success: false, error: "Failed to upload attachment" },
      { status: 500 }
    );
  }
}

// DELETE /api/candidates/[id]/attachments?attachmentId=xxx - Delete attachment
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Authenticate user
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id: candidateId } = await params;
    const { searchParams } = new URL(request.url);
    const attachmentId = searchParams.get("attachmentId");

    if (!attachmentId) {
      return NextResponse.json(
        { success: false, error: "Attachment ID required" },
        { status: 400 }
      );
    }

    // Verify the attachment belongs to this candidate AND the candidate belongs to user's company
    const attachment = await prisma.attachment.findFirst({
      where: {
        id: attachmentId,
        candidateId,
        candidate: {
          companyId: authUser.companyId  // Ensure same company
        }
      },
    });

    if (!attachment) {
      return NextResponse.json(
        { success: false, error: "Attachment not found" },
        { status: 404 }
      );
    }

    // Delete from database (blob cleanup can be done separately)
    await prisma.attachment.delete({
      where: { id: attachmentId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting attachment:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete attachment" },
      { status: 500 }
    );
  }
}
