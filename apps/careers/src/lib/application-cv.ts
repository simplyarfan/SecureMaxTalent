/**
 * CV handling for job applications.
 *
 * CVs are stored exactly as the candidate uploaded them. We never read,
 * parse or extract anything from the file: recruiters open the original.
 */

import { DocumentType } from "@prisma/client";
import prisma from "@/lib/db";
import { downloadFile, generateVisitorId, uploadApplicationFile } from "@/lib/onedrive";

export const MAX_CV_SIZE = 10 * 1024 * 1024; // 10MB

const PDF = "application/pdf";
const DOC = "application/msword";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const MIME_BY_EXTENSION: Record<string, string> = { pdf: PDF, doc: DOC, docx: DOCX };

/** Shown to the candidate when storage is unavailable, so they can retry. */
export const CV_STORAGE_ERROR =
  "We couldn't save your CV just now. Nothing was submitted, so please try again in a minute.";

export interface StoredCv {
  documentId: string;
  fileName: string;
}

/**
 * Work out the real type of an uploaded CV from its first bytes.
 * Browsers sometimes send an empty or generic MIME type, and a renamed
 * file can lie about its extension, so the bytes are the source of truth.
 */
function sniffCvMimeType(buffer: Buffer, fileName: string): string | null {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";

  // %PDF
  if (buffer.subarray(0, 4).toString("latin1") === "%PDF") return PDF;
  // ZIP container (DOCX)
  if (buffer[0] === 0x50 && buffer[1] === 0x4b && ext === "docx") return DOCX;
  // OLE compound file (legacy DOC)
  if (buffer.subarray(0, 4).toString("hex") === "d0cf11e0" && ext === "doc") return DOC;

  return null;
}

/**
 * Validate an uploaded CV file. Returns a candidate-facing error, or null.
 */
export async function readCvUpload(
  file: File
): Promise<{ buffer: Buffer; mimeType: string; fileName: string } | { error: string }> {
  if (file.size === 0) return { error: "The CV file is empty." };
  if (file.size > MAX_CV_SIZE) return { error: "CV file size exceeds the 10MB limit." };

  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (!MIME_BY_EXTENSION[ext]) return { error: "Please upload your CV as a PDF, DOC or DOCX file." };

  const buffer = Buffer.from(await file.arrayBuffer());
  const mimeType = sniffCvMimeType(buffer, file.name);
  if (!mimeType) {
    return { error: "This file doesn't look like a valid PDF or Word document. Please re-export it and try again." };
  }

  // Keep the candidate's own file name, minus any path or control characters.
  const fileName = file.name.replace(/[\\/\x00-\x1f]/g, "_").slice(0, 200);
  return { buffer, mimeType, fileName };
}

/**
 * Upload a CV and create its Document record.
 * Throws if storage fails: callers must not create an application without its CV.
 */
export async function storeApplicationCv(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  jobId: string;
  candidateId?: string;
}): Promise<StoredCv> {
  const upload = await uploadApplicationFile(
    params.buffer,
    params.fileName,
    params.jobId,
    generateVisitorId(),
    "cv",
    params.mimeType
  );

  const document = await prisma.document.create({
    data: {
      oneDriveId: upload.fileId,
      fileName: params.fileName,
      fileSize: upload.fileSize,
      mimeType: params.mimeType,
      webUrl: upload.webUrl,
      downloadUrl: upload.downloadUrl,
      folderPath: upload.folderPath,
      documentType: DocumentType.CV,
      candidateId: params.candidateId ?? null,
    },
  });

  return { documentId: document.id, fileName: params.fileName };
}

/**
 * Copy a CV the candidate saved on their profile into a new application, so
 * the application keeps the exact CV it was sent with even if the profile
 * CV is replaced later.
 */
export async function copySavedCvToApplication(params: {
  storagePath: string;
  fileName: string;
  jobId: string;
  candidateId?: string;
}): Promise<StoredCv> {
  const buffer = await downloadFile(params.storagePath);
  const ext = params.fileName.split(".").pop()?.toLowerCase() || "";
  const mimeType = sniffCvMimeType(buffer, params.fileName) || MIME_BY_EXTENSION[ext] || PDF;

  return storeApplicationCv({
    buffer,
    fileName: params.fileName,
    mimeType,
    jobId: params.jobId,
    candidateId: params.candidateId,
  });
}

/**
 * Copy one of the extra documents saved on a candidate's profile (certificate,
 * portfolio, references) into a new application, the same way as the saved CV.
 */
export async function copySavedDocumentToApplication(params: {
  storagePath: string;
  fileName: string;
  mimeType: string;
  jobId: string;
  candidateId?: string;
}): Promise<{ documentId: string }> {
  const buffer = await downloadFile(params.storagePath);
  const upload = await uploadApplicationFile(
    buffer,
    params.fileName,
    params.jobId,
    generateVisitorId(),
    "document",
    params.mimeType
  );
  const document = await prisma.document.create({
    data: {
      oneDriveId: upload.fileId,
      fileName: params.fileName,
      fileSize: upload.fileSize,
      mimeType: params.mimeType,
      webUrl: upload.webUrl,
      downloadUrl: upload.downloadUrl,
      folderPath: upload.folderPath,
      documentType: DocumentType.OTHER,
      candidateId: params.candidateId ?? null,
    },
  });
  return { documentId: document.id };
}

/** The URL recruiters use to open a stored CV. It never expires. */
export function cvViewPath(documentId: string): string {
  return `/api/files/${documentId}?view=true`;
}
