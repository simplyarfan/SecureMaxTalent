/**
 * Attachment file rules shared by the upload forms and the API (safe for client code).
 */

export const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024; // 10MB

export const ALLOWED_ATTACHMENT_EXTENSIONS: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  txt: "text/plain",
};

/** Value for an <input type="file" accept="..."> */
export const ATTACHMENT_ACCEPT = Object.keys(ALLOWED_ATTACHMENT_EXTENSIONS)
  .map((ext) => `.${ext}`)
  .join(",");

export const ATTACHMENT_TYPES_LABEL = "PDF, Word, PNG, JPG or TXT";

/** Client-side check before uploading; the server checks again. */
export function attachmentError(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (!ALLOWED_ATTACHMENT_EXTENSIONS[ext]) return `Allowed file types: ${ATTACHMENT_TYPES_LABEL}`;
  if (file.size > MAX_ATTACHMENT_SIZE) return "File size must be less than 10MB";
  return null;
}
