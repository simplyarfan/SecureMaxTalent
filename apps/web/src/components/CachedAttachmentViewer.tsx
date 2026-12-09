"use client";

import { DocumentViewer } from "./DocumentViewer";

interface CachedAttachmentViewerProps {
  attachmentId: string;
  storagePath: string | null;
  fileName: string;
  fileType: string | null;
  fileUrl: string;
  displayName: string;
}

/**
 * Preview for a recruiter-added application attachment.
 * Uses the same viewer as CVs; the file endpoint finds the attachment by its id.
 */
export function CachedAttachmentViewer({ attachmentId, fileName, fileUrl, displayName }: CachedAttachmentViewerProps) {
  return <DocumentViewer documentId={attachmentId} url={fileUrl} fileName={displayName || fileName} />;
}

export default CachedAttachmentViewer;
