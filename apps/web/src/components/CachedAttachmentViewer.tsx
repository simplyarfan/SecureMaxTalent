"use client";

import { useState, useEffect, useCallback } from "react";
import {
  FileText,
  Download,
  Loader2,
  AlertCircle,
  Maximize2,
} from "lucide-react";

// Global cache for blob URLs - persists across component unmounts
const blobCache = new Map<string, string>();

interface CachedAttachmentViewerProps {
  attachmentId: string;
  storagePath: string | null;
  fileName: string;
  fileType: string | null;
  fileUrl: string;
  displayName: string;
}

export function CachedAttachmentViewer({
  attachmentId,
  storagePath,
  fileName,
  fileType,
  fileUrl,
  displayName,
}: CachedAttachmentViewerProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Safe file name with fallback
  const safeFileName = fileName || "document";
  const safeDisplayName = displayName || safeFileName;

  // Determine file types
  const isPdf = fileType?.includes("pdf") || safeFileName.toLowerCase().endsWith(".pdf");
  const isDocx = safeFileName.toLowerCase().endsWith(".docx") || safeFileName.toLowerCase().endsWith(".doc");

  // Generate cache key
  const cacheKey = storagePath || attachmentId || "unknown";

  // Get the fetch URL - prefer storagePath (OneDrive ID) over direct URL
  const fetchUrl = storagePath
    ? `/api/files/${encodeURIComponent(storagePath)}?view=true`
    : fileUrl || "";

  const downloadUrl = storagePath
    ? `/api/files/${encodeURIComponent(storagePath)}?download=true`
    : fileUrl || "";

  // Fetch and cache the file
  const fetchAndCache = useCallback(async () => {
    // Check if we have a valid URL
    if (!fetchUrl) {
      setError("No file URL available");
      setIsLoading(false);
      return;
    }

    // Check cache first
    const cached = blobCache.get(cacheKey);
    if (cached) {
      setBlobUrl(cached);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(fetchUrl, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error(`Failed to load file: ${response.status}`);
      }

      // Check if response is JSON (error response) instead of file content
      const contentType = response.headers.get("Content-Type") || "";
      if (contentType.includes("application/json")) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to load file content");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      // Store in cache
      blobCache.set(cacheKey, url);
      setBlobUrl(url);
    } catch (err) {
      console.error("Error fetching attachment:", err);
      setError(err instanceof Error ? err.message : "Failed to load file");
    } finally {
      setIsLoading(false);
    }
  }, [cacheKey, fetchUrl]);

  useEffect(() => {
    fetchAndCache();
  }, [fetchAndCache]);

  const openInNewTab = () => {
    if (blobUrl) {
      window.open(blobUrl, "_blank");
    } else {
      window.open(fetchUrl, "_blank");
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 bg-gray-50 rounded-lg border">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500 mb-3" />
        <p className="text-sm text-gray-600">Loading {safeDisplayName}...</p>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-12 bg-red-50 rounded-lg border border-red-200">
        <AlertCircle className="h-8 w-8 text-red-500 mb-3" />
        <p className="text-sm text-red-600 mb-2">Failed to load attachment</p>
        <p className="text-xs text-red-500 mb-4">{error}</p>
        <button
          onClick={fetchAndCache}
          className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors"
        >
          Try Again
        </button>
      </div>
    );
  }

  // DOCX/DOC viewer - use iframe with cached blob or proxy
  if (isDocx) {
    return (
      <div className="flex flex-col rounded-lg border overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2 bg-gray-50 border-b">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-blue-500" />
            <span className="text-sm font-medium text-gray-700 truncate max-w-[200px]">
              {safeDisplayName}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={openInNewTab}
              className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded"
              title="Open in new tab"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <a
              href={downloadUrl}
              download={safeFileName}
              className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded"
              title="Download"
            >
              <Download className="h-4 w-4" />
            </a>
          </div>
        </div>
        {/* Document content */}
        <iframe
          src={blobUrl || fetchUrl}
          className="w-full h-[500px] bg-white"
          title={safeDisplayName}
        />
      </div>
    );
  }

  // PDF or other file types using native browser viewer
  if (blobUrl) {
    return (
      <div className="flex flex-col rounded-lg border overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2 bg-gray-50 border-b">
          <div className="flex items-center gap-2">
            <FileText className={`h-4 w-4 ${isPdf ? "text-red-500" : "text-gray-500"}`} />
            <span className="text-sm font-medium text-gray-700 truncate max-w-[200px]">
              {safeDisplayName}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={openInNewTab}
              className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded"
              title="Open in new tab"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <a
              href={downloadUrl}
              download={safeFileName}
              className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded"
              title="Download"
            >
              <Download className="h-4 w-4" />
            </a>
          </div>
        </div>
        {isPdf ? (
          // Use object tag for PDF - native browser viewer
          <object
            data={blobUrl}
            type="application/pdf"
            className="w-full h-[500px]"
          >
            <div className="flex flex-col items-center justify-center py-12">
              <AlertCircle className="h-8 w-8 text-gray-400 mb-3" />
              <p className="text-sm text-gray-600 mb-4">Cannot preview PDF in browser</p>
              <a
                href={downloadUrl}
                download={safeFileName}
                className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700"
              >
                Download File
              </a>
            </div>
          </object>
        ) : (
          <iframe
            src={blobUrl}
            className="w-full h-[500px] bg-white"
            title={safeDisplayName}
          />
        )}
      </div>
    );
  }

  // Fallback when nothing works
  return (
    <div className="flex flex-col items-center justify-center py-12 bg-gray-50 rounded-lg border">
      <AlertCircle className="h-8 w-8 text-gray-400 mb-3" />
      <p className="text-sm text-gray-600 mb-4">Cannot preview this file</p>
      <a
        href={downloadUrl}
        download={safeFileName}
        className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700"
      >
        Download File
      </a>
    </div>
  );
}

// Utility to clear the cache (can be called on logout or when needed)
export function clearAttachmentCache() {
  blobCache.forEach((url) => URL.revokeObjectURL(url));
  blobCache.clear();
}
