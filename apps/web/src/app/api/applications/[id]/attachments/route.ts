import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { uploadFile, deleteFile as deleteOneDriveFile } from "@/lib/onedrive";
import { getCurrentUser } from "@/lib/auth";

const MAX_ATTACHMENTS = 5;

// GET /api/applications/[id]/attachments - Get all attachments for an application
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    // Verify application exists
    const application = await prisma.application.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Get all attachments for this application
    const attachments = await prisma.applicationAttachment.findMany({
      where: { applicationId: id },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: attachments,
    });
  } catch (error) {
    console.error("Error fetching attachments:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch attachments" },
      { status: 500 }
    );
  }
}

// POST /api/applications/[id]/attachments - Upload attachment for an application
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    console.log("[Attachments POST] Starting upload...");

    const user = await getCurrentUser();
    console.log("[Attachments POST] User:", user ? user.id : "null");

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id: applicationId } = await params;
    console.log("[Attachments POST] Application ID:", applicationId);

    // Verify application exists
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: { attachments: true },
    });

    if (!application) {
      console.log("[Attachments POST] Application not found");
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Check attachment limit
    if (application.attachments.length >= MAX_ATTACHMENTS) {
      return NextResponse.json(
        { success: false, error: `Maximum ${MAX_ATTACHMENTS} attachments allowed per application` },
        { status: 400 }
      );
    }

    console.log("[Attachments POST] Parsing formData...");
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const displayName = formData.get("displayName") as string | null;
    console.log("[Attachments POST] File:", file?.name, "Size:", file?.size, "Type:", file?.type);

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

    // Upload to OneDrive
    const timestamp = Date.now();
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
    const storagePath = `/Attachments/${applicationId}`;
    const fileName = `${timestamp}-${sanitizedName}`;

    console.log("[Attachments POST] Converting file to buffer...");
    // Convert file to Buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    console.log("[Attachments POST] Buffer size:", buffer.length);

    console.log("[Attachments POST] Uploading to OneDrive...");
    const uploadResult = await uploadFile(buffer, fileName, storagePath, file.type);
    console.log("[Attachments POST] Upload result:", uploadResult.fileId);

    // Create attachment record
    // Store the OneDrive file ID in storagePath for later deletion
    console.log("[Attachments POST] Creating attachment record...");
    const attachment = await prisma.applicationAttachment.create({
      data: {
        applicationId,
        displayName: displayName || file.name,
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        fileUrl: uploadResult.downloadUrl,
        storagePath: uploadResult.fileId, // Store OneDrive file ID for deletion
        uploadedById: user.id,
      },
    });

    // Create activity record
    await prisma.activity.create({
      data: {
        application: { connect: { id: applicationId } },
        user: { connect: { id: user.id } },
        action: "ATTACHMENT_ADDED",
        metadata: { description: `Attachment "${displayName || file.name}" added by ${user.fullName}` },
        entityType: "APPLICATION",
        entityId: applicationId,
      },
    });

    console.log("[Attachments POST] Success!");
    return NextResponse.json({
      success: true,
      data: attachment,
    });
  } catch (error) {
    console.error("[Attachments POST] Error uploading attachment:", error);
    // Return more detailed error message in development
    const errorMessage = error instanceof Error ? error.message : "Failed to upload attachment";
    return NextResponse.json(
      { success: false, error: errorMessage, details: String(error) },
      { status: 500 }
    );
  }
}

// DELETE /api/applications/[id]/attachments?attachmentId=xxx - Delete attachment
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id: applicationId } = await params;
    const { searchParams } = new URL(request.url);
    const attachmentId = searchParams.get("attachmentId");

    if (!attachmentId) {
      return NextResponse.json(
        { success: false, error: "Attachment ID required" },
        { status: 400 }
      );
    }

    // Verify the attachment belongs to this application
    const attachment = await prisma.applicationAttachment.findFirst({
      where: {
        id: attachmentId,
        applicationId,
      },
    });

    if (!attachment) {
      return NextResponse.json(
        { success: false, error: "Attachment not found" },
        { status: 404 }
      );
    }

    // Delete from OneDrive if storagePath contains a OneDrive file ID
    if (attachment.storagePath) {
      try {
        await deleteOneDriveFile(attachment.storagePath);
      } catch (error) {
        console.error("Failed to delete file from OneDrive:", error);
        // Continue to delete from database even if OneDrive delete fails
      }
    }

    // Delete from database
    await prisma.applicationAttachment.delete({
      where: { id: attachmentId },
    });

    // Create activity record
    await prisma.activity.create({
      data: {
        application: { connect: { id: applicationId } },
        user: { connect: { id: user.id } },
        action: "ATTACHMENT_REMOVED",
        metadata: { description: `Attachment "${attachment.displayName}" removed by ${user.fullName}` },
        entityType: "APPLICATION",
        entityId: applicationId,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting attachment:", error);
    const errorMessage = error instanceof Error ? error.message : "Failed to delete attachment";
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}
