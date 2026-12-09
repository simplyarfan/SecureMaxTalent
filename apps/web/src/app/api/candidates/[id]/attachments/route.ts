import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { deleteFile, uploadFile } from "@/lib/onedrive";
import { getCurrentUser } from "@/lib/auth";
import { MAX_ATTACHMENTS, readAttachment, storedFileUrl } from "@/lib/attachments";

type RouteParams = { params: Promise<{ id: string }> };

// POST /api/candidates/[id]/attachments - Upload an attachment for a candidate
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id: candidateId } = await params;
    const candidate = await prisma.candidate.findFirst({
      where: { id: candidateId, companyId: user.companyId },
      select: { id: true, _count: { select: { attachments: true } } },
    });
    if (!candidate) {
      return NextResponse.json({ success: false, error: "Candidate not found" }, { status: 404 });
    }
    if (candidate._count.attachments >= MAX_ATTACHMENTS) {
      return NextResponse.json(
        { success: false, error: `Maximum ${MAX_ATTACHMENTS} attachments allowed per candidate` },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const result = await readAttachment(formData.get("file") as File | null);
    if (!result.ok) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }
    const file = result.file;

    let upload;
    try {
      upload = await uploadFile(file.buffer, file.storageName, `/Candidates/${candidateId}/Attachments`, file.mimeType);
    } catch (error) {
      console.error("Attachment storage failed:", error);
      return NextResponse.json(
        { success: false, error: "File storage is unavailable right now. Please try again shortly." },
        { status: 503 }
      );
    }

    const attachment = await prisma.attachment.create({
      data: {
        candidateId,
        fileName: file.originalName,
        fileType: file.mimeType,
        fileSize: file.size,
        fileUrl: storedFileUrl(upload.fileId),
        storagePath: upload.fileId,
        uploadedById: user.id,
      },
    });

    return NextResponse.json({ success: true, data: attachment });
  } catch (error) {
    console.error("Error uploading attachment:", error);
    return NextResponse.json({ success: false, error: "Failed to upload attachment" }, { status: 500 });
  }
}

// DELETE /api/candidates/[id]/attachments?attachmentId=xxx - Delete an attachment
export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id: candidateId } = await params;
    const attachmentId = new URL(request.url).searchParams.get("attachmentId");
    if (!attachmentId) {
      return NextResponse.json({ success: false, error: "Attachment ID required" }, { status: 400 });
    }

    const attachment = await prisma.attachment.findFirst({
      where: { id: attachmentId, candidateId, candidate: { companyId: user.companyId } },
    });
    if (!attachment) {
      return NextResponse.json({ success: false, error: "Attachment not found" }, { status: 404 });
    }

    await prisma.attachment.delete({ where: { id: attachmentId } });

    // Older records stored a folder path here; only real file ids can be removed.
    if (attachment.storagePath && !attachment.storagePath.startsWith("/")) {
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
