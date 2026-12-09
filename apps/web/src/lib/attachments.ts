/**
 * Shared rules for files staff attach to candidates and applications.
 */

import { ALLOWED_ATTACHMENT_EXTENSIONS, MAX_ATTACHMENT_SIZE } from "./attachment-types";

export { ALLOWED_ATTACHMENT_EXTENSIONS, MAX_ATTACHMENT_SIZE };
export const MAX_ATTACHMENTS = 5;

export interface ValidAttachment {
  buffer: Buffer;
  /** Safe file name for storage, made unique with a timestamp prefix. */
  storageName: string;
  /** The name the user uploaded, for display. */
  originalName: string;
  mimeType: string;
  size: number;
}

/** Returns the validated file, or a user-facing error message. */
export async function readAttachment(
  file: File | null
): Promise<{ ok: true; file: ValidAttachment } | { ok: false; error: string }> {
  if (!file || typeof file === "string" || file.size === 0) {
    return { ok: false, error: "Please choose a file to upload" };
  }
  if (file.size > MAX_ATTACHMENT_SIZE) {
    return { ok: false, error: "File size must be less than 10MB" };
  }

  const originalName = file.name.trim() || "file";
  const ext = originalName.split(".").pop()?.toLowerCase() || "";
  const mimeType = ALLOWED_ATTACHMENT_EXTENSIONS[ext];
  if (!mimeType) {
    return { ok: false, error: "Allowed file types: PDF, Word, PNG, JPG or TXT" };
  }

  const base = originalName
    .slice(0, originalName.length - ext.length - 1)
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80) || "file";

  return {
    ok: true,
    file: {
      buffer: Buffer.from(await file.arrayBuffer()),
      storageName: `${Date.now()}-${base}.${ext}`,
      originalName: originalName.slice(0, 200),
      mimeType,
      size: file.size,
    },
  };
}

/** App URL for a stored file. OneDrive download links expire, so never store those. */
export function storedFileUrl(storageId: string): string {
  return `/api/files/${encodeURIComponent(storageId)}?view=true`;
}
