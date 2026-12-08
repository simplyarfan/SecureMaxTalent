import { NextResponse } from "next/server";
import mammoth from "mammoth";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { deleteFile, downloadFile, getFileInfo } from "@/lib/onedrive";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: DOCX_MIME,
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  txt: "text/plain",
};
/** Types the browser can show directly. */
const INLINE_TYPES = new Set(["application/pdf", "image/png", "image/jpeg", "image/gif", "image/webp", "text/plain"]);

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Cache-Control": "private, no-store",
};

interface ResolvedFile {
  oneDriveId: string;
  fileName: string;
  mimeType: string;
  fileSize: number | null;
  /** Companies allowed to open this file. Empty means nobody in the HR app. */
  companyIds: string[];
  documentId?: string;
}

function mimeFor(fileName: string, stored?: string | null): string {
  if (stored && stored !== "application/octet-stream") return stored;
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  return MIME_BY_EXTENSION[ext] || "application/octet-stream";
}

function contentDisposition(type: "inline" | "attachment", fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

/**
 * Find the file behind an id and which companies may open it.
 * Accepts a Document id, an ApplicationAttachment id, or a OneDrive file id
 * that one of those records (or a candidate's saved CV) points to.
 */
async function resolveFile(id: string): Promise<ResolvedFile | null> {
  const document = await prisma.document.findFirst({
    where: { OR: [{ id }, { oneDriveId: id }] },
    select: {
      id: true,
      oneDriveId: true,
      fileName: true,
      mimeType: true,
      fileSize: true,
      candidate: { select: { companyId: true } },
      application: { select: { job: { select: { companyId: true } } } },
    },
  });
  if (document) {
    return {
      oneDriveId: document.oneDriveId,
      fileName: document.fileName,
      mimeType: mimeFor(document.fileName, document.mimeType),
      fileSize: document.fileSize,
      companyIds: [document.candidate?.companyId, document.application?.job.companyId].filter(
        (value): value is string => !!value
      ),
      documentId: document.id,
    };
  }

  const attachment = await prisma.applicationAttachment.findFirst({
    where: { OR: [{ id }, { storagePath: id }] },
    select: {
      storagePath: true,
      fileName: true,
      fileType: true,
      fileSize: true,
      application: { select: { job: { select: { companyId: true } } } },
    },
  });
  if (attachment?.storagePath) {
    return {
      oneDriveId: attachment.storagePath,
      fileName: attachment.fileName,
      mimeType: mimeFor(attachment.fileName, attachment.fileType),
      fileSize: attachment.fileSize,
      companyIds: [attachment.application.job.companyId],
    };
  }

  const candidateAttachment = await prisma.attachment.findFirst({
    where: { OR: [{ id }, { storagePath: id }] },
    select: {
      storagePath: true,
      fileName: true,
      fileType: true,
      fileSize: true,
      candidate: { select: { companyId: true } },
    },
  });
  // Older candidate attachments stored a folder path instead of a file id.
  if (candidateAttachment?.storagePath && !candidateAttachment.storagePath.startsWith("/")) {
    return {
      oneDriveId: candidateAttachment.storagePath,
      fileName: candidateAttachment.fileName,
      mimeType: mimeFor(candidateAttachment.fileName, candidateAttachment.fileType),
      fileSize: candidateAttachment.fileSize,
      companyIds: [candidateAttachment.candidate.companyId],
    };
  }

  // Older records keep a bare OneDrive id on the candidate or their portal account.
  const candidates = await prisma.candidate.findMany({
    where: { OR: [{ resumeStoragePath: id }, { account: { resumeStoragePath: id } }] },
    select: { companyId: true, resumeFileName: true, account: { select: { resumeFileName: true } } },
    take: 20,
  });
  if (candidates.length > 0) {
    let fileName = candidates[0].resumeFileName || candidates[0].account?.resumeFileName || "CV";
    let fileSize: number | null = null;
    try {
      const info = await getFileInfo(id);
      fileName = candidates[0].resumeFileName || info.name || fileName;
      fileSize = info.size ?? null;
    } catch {
      // Name and size are cosmetic; the download below reports real failures.
    }
    return {
      oneDriveId: id,
      fileName,
      mimeType: mimeFor(fileName),
      fileSize,
      companyIds: candidates.map((c) => c.companyId),
    };
  }

  return null;
}

/** Word documents are converted to plain HTML for preview, inside a locked-down sandbox. */
async function docxPreview(buffer: Buffer): Promise<string> {
  const { value } = await mammoth.convertToHtml({ buffer });
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body{font-family:"Inter Variable",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;line-height:1.6;color:#0b0b0f;max-width:820px;margin:0 auto;padding:40px 28px;background:#fff;font-size:14px}
  h1,h2,h3,h4{line-height:1.25;margin:1.4em 0 .5em}h1{font-size:1.6rem}h2{font-size:1.3rem}h3{font-size:1.1rem}
  p{margin:0 0 .8em}ul,ol{margin:0 0 1em;padding-left:1.6em}li{margin-bottom:.25em}
  table{border-collapse:collapse;width:100%;margin:1em 0}td,th{border:1px solid #e4e4e8;padding:6px 10px;text-align:left;vertical-align:top}
  img{max-width:100%;height:auto}a{color:#0b0b0f}
</style></head><body>${value}</body></html>`;
}

/**
 * GET /api/files/[id]
 * - ?view=true: the file for in-app preview (PDF and images inline, Word as HTML)
 * - ?download=true: the original file as a download
 * - neither: file details as JSON
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user?.id) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const wantsDownload = searchParams.get("download") === "true";
  const wantsView = searchParams.get("view") === "true";

  try {
    const file = await resolveFile(decodeURIComponent(id));
    // Same answer for "missing" and "another company's", so ids can't be probed.
    if (!file || !file.companyIds.includes(user.companyId)) {
      return NextResponse.json({ success: false, error: "File not found" }, { status: 404 });
    }

    if (!wantsDownload && !wantsView) {
      return NextResponse.json({
        success: true,
        data: {
          id: file.documentId ?? file.oneDriveId,
          fileName: file.fileName,
          mimeType: file.mimeType,
          fileSize: file.fileSize,
          viewUrl: `/api/files/${encodeURIComponent(id)}?view=true`,
          downloadUrl: `/api/files/${encodeURIComponent(id)}?download=true`,
        },
      });
    }

    const buffer = await downloadFile(file.oneDriveId);

    if (wantsView && file.mimeType === DOCX_MIME) {
      try {
        const html = await docxPreview(buffer);
        return new NextResponse(html, {
          headers: {
            ...SECURITY_HEADERS,
            "Content-Type": "text/html; charset=utf-8",
            // No scripts, no network: the preview can only show text and inline images.
            "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
          },
        });
      } catch (error) {
        console.error("[Files] Word preview failed, sending the original:", error);
      }
    }

    if (wantsView && !INLINE_TYPES.has(file.mimeType) && file.mimeType !== DOCX_MIME) {
      // Legacy .doc and other formats can't be previewed in a browser.
      return NextResponse.json(
        { success: false, error: "This file type can't be previewed. Download it to open.", code: "NO_PREVIEW" },
        { status: 415 }
      );
    }

    const inline = wantsView && INLINE_TYPES.has(file.mimeType);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        ...SECURITY_HEADERS,
        "Content-Type": file.mimeType,
        "Content-Length": String(buffer.length),
        "Content-Disposition": contentDisposition(inline ? "inline" : "attachment", file.fileName),
      },
    });
  } catch (error) {
    console.error("[Files] Could not open file:", error);
    return NextResponse.json(
      { success: false, error: "The file couldn't be loaded from storage. Please try again." },
      { status: 502 }
    );
  }
}

/** DELETE /api/files/[id] - Remove a stored document. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user?.id) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;
    const file = await resolveFile(id);
    if (!file?.documentId || !file.companyIds.includes(user.companyId)) {
      return NextResponse.json({ success: false, error: "File not found" }, { status: 404 });
    }

    await prisma.document.delete({ where: { id: file.documentId } });
    deleteFile(file.oneDriveId).catch((error) => console.error("[Files] Storage delete failed:", error));

    return NextResponse.json({ success: true, message: "File deleted" });
  } catch (error) {
    console.error("[Files] Delete failed:", error);
    return NextResponse.json({ success: false, error: "Failed to delete file" }, { status: 500 });
  }
}
