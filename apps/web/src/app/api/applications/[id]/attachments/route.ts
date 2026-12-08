import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { uploadFile, deleteFile } from "@/lib/onedrive";
import { getCurrentUser } from "@/lib/auth";
import { MAX_ATTACHMENTS, readAttachment, storedFileUrl } from "@/lib/attachments";

type RouteParams = { params: Promise<{ id: string }> };

const MAX_DISPLAY_NAME_LENGTH = 120;

function unauthorized() {
  return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
}

function applicationNotFound() {
  return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });
}

// GET /api/applications/[id]/attachments - Attachments for an application
export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();

    const { id } = await params;
    const application = await prisma.application.findFirst({
      where: { id, job: { companyId: user.companyId } },
      select: { id: true },
    });
    if (!application) return applicationNotFound();

    const attachments = await prisma.applicationAttachment.findMany({
      where: { applicationId: id },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, data: attachments });
  } catch (error) {
    console.error("Error fetching attachments:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch attachments" }, { status: 500 });
  }
}

// POST /api/applications/[id]/attachments - Upload an attachment for an application
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();

    const { id: applicationId } = await params;
    const application = await prisma.application.findFirst({
      where: { id: applicationId, job: { companyId: user.companyId } },
      select: { id: true, _count: { select: { attachments: true } } },
    });
    if (!application) return applicationNotFound();
    if (application._count.attachments >= MAX_ATTACHMENTS) {
      return NextResponse.json(
        { success: false, error: `Maximum ${MAX_ATTACHMENTS} attachments allowed per application` },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const result = await readAttachment(formData.get("file") as File | null);
    if (!result.ok) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }
    const file = result.file;
    const rawDisplayName = formData.get("displayName");
    const displayName =
      (typeof rawDisplayName === "string" ? rawDisplayName.trim().slice(0, MAX_DISPLAY_NAME_LENGTH) : "") ||
      file.originalName;

    let upload;
    try {
      upload = await uploadFile(file.buffer, file.storageName, `/Attachments/${applicationId}`, file.mimeType);
    } catch (error) {
      console.error("Attachment storage failed:", error);
      return NextResponse.json(
        { success: false, error: "File storage is unavailable right now. Please try again shortly." },
        { status: 503 }
      );
    }

    const attachment = await prisma.$transaction(async (tx) => {
      const created = await tx.applicationAttachment.create({
        data: {
          applicationId,
          displayName,
          fileName: file.originalName,
          fileType: file.mimeType,
          fileSize: file.size,
          fileUrl: storedFileUrl(upload.fileId),
          storagePath: upload.fileId,
          uploadedById: user.id,
        },
      });
      await tx.activity.create({
        data: {
          application: { connect: { id: applicationId } },
          user: { connect: { id: user.id } },
          action: "ATTACHMENT_ADDED",
          metadata: { description: `Attachment "${displayName}" added by ${user.fullName}` },
          entityType: "APPLICATION",
          entityId: applicationId,
        },
      });
      return created;
    });

    return NextResponse.json({ success: true, data: attachment });
  } catch (error) {
    console.error("Error uploading attachment:", error);
    return NextResponse.json({ success: false, error: "Failed to upload attachment" }, { status: 500 });
  }
}

// DELETE /api/applications/[id]/attachments?attachmentId=xxx - Delete an attachment
export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();

    const { id: applicationId } = await params;
    const attachmentId = new URL(request.url).searchParams.get("attachmentId");
    if (!attachmentId) {
      return NextResponse.json({ success: false, error: "Attachment ID required" }, { status: 400 });
    }

    const attachment = await prisma.applicationAttachment.findFirst({
      where: { id: attachmentId, applicationId, application: { job: { companyId: user.companyId } } },
    });
    if (!attachment) {
      return NextResponse.json({ success: false, error: "Attachment not found" }, { status: 404 });
    }

    await prisma.$transaction([
      prisma.applicationAttachment.delete({ where: { id: attachmentId } }),
      prisma.activity.create({
        data: {
          application: { connect: { id: applicationId } },
          user: { connect: { id: user.id } },
          action: "ATTACHMENT_REMOVED",
          metadata: { description: `Attachment "${attachment.displayName}" removed by ${user.fullName}` },
          entityType: "APPLICATION",
          entityId: applicationId,
        },
      }),
    ]);

    if (attachment.storagePath) {
      try {
        await deleteFile(attachment.storagePath);
      } catch (error) {
        console.error("Failed to delete attachment file from storage:", error);
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting attachment:", error);
    return NextResponse.json({ success: false, error: "Failed to delete attachment" }, { status: 500 });
  }
}
