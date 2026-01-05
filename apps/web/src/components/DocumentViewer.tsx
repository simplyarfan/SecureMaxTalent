"use client";

import { useState, useEffect, useCallback } from "react";
import {
  FileText,
  Download,
  ExternalLink,
  Loader2,
  AlertCircle,
  Maximize2,
} from "lucide-react";

// Global cache for blob URLs - persists across component unmounts
const documentBlobCache = new Map<string, string>();

// Helper to detect external OneDrive/SharePoint URLs that cannot be fetched due to CORS
function isExternalStorageUrl(url: string | undefined): boolean {
  if (!url) return false;
  const urlLower = url.toLowerCase();
  return (
    urlLower.includes("sharepoint.com") ||
    urlLower.includes("onedrive.") ||
    urlLower.includes("graph.microsoft.com") ||
    urlLower.includes("1drv.ms")
  );
}

interface DocumentViewerProps {
  url: string;
  fileName?: string;
  className?: string;
  /** Document ID for proxied viewing (avoids CORS issues with OneDrive) */
  documentId?: string;
}

/**
 * DocumentViewer component for inline viewing of documents with blob caching
 * - PDFs: Uses browser's native PDF viewer via object tag
 * - DOCX/DOC: Displays inline via iframe (server converts to HTML)
 * - Caches blob URLs globally for instant re-viewing
 */
export function DocumentViewer({ url, fileName, className = "", documentId }: DocumentViewerProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Safe display name with fallback
  const safeFileName = fileName || "document";
  const displayName = safeFileName || url?.split("/")?.pop()?.split("?")[0] || "Document";

  // Determine file type from URL or filename
  const getFileType = (): "pdf" | "docx" | "doc" | "unknown" => {
    const urlLower = (url || "").toLowerCase();
    const fileNameLower = safeFileName.toLowerCase();

    if (urlLower.includes(".pdf") || fileNameLower.endsWith(".pdf")) {
      return "pdf";
    }
    if (urlLower.includes(".docx") || fileNameLower.endsWith(".docx")) {
      return "docx";
    }
    if (urlLower.includes(".doc") || fileNameLower.endsWith(".doc")) {
      return "doc";
    }
    return "unknown";
  };

  const fileType = getFileType();
  const isPdf = fileType === "pdf";
  const isDocx = fileType === "docx" || fileType === "doc";

  // Detect if URL is an external storage URL (OneDrive/SharePoint) without a documentId
  // In this case, we cannot fetch due to CORS - only download is possible
  const isExternalWithoutProxy = !documentId && isExternalStorageUrl(url);

  // Generate cache key - prefer documentId for uniqueness
  const cacheKey = documentId || url || "unknown";

  // Use proxied URL if documentId is provided (avoids CORS issues with OneDrive)
  const fetchUrl = documentId ? `/api/files/${documentId}?view=true` : url || "";
  const downloadUrl = documentId ? `/api/files/${documentId}?download=true` : url || "";

  // Fetch and cache the file
  const fetchAndCache = useCallback(async () => {
    // Check if we have a valid URL
    if (!fetchUrl) {
      setError("No file URL available");
      setIsLoading(false);
      return;
    }

    // Skip fetching for external URLs without proxy (CORS will block)
    if (isExternalWithoutProxy) {
      setIsLoading(false);
      return;
    }

    // Check cache first
    const cached = documentBlobCache.get(cacheKey);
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
      const blobUrlResult = URL.createObjectURL(blob);

      // Store in cache
      documentBlobCache.set(cacheKey, blobUrlResult);
      setBlobUrl(blobUrlResult);
    } catch (err) {
      console.error("Error fetching document:", err);
      setError(err instanceof Error ? err.message : "Failed to load file");
    } finally {
      setIsLoading(false);
    }
  }, [cacheKey, fetchUrl, isExternalWithoutProxy]);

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

  // External URL without proxy - download only (cannot fetch due to CORS)
  if (isExternalWithoutProxy && !isLoading) {
    return (
      <div className={`flex flex-col ${className}`}>
        <div className="flex items-center justify-between p-3 bg-gray-50 border-b rounded-t-lg">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className={`h-5 w-5 flex-shrink-0 ${isPdf ? "text-red-500" : "text-blue-500"}`} />
            <span className="text-sm font-medium text-gray-700 truncate" title={displayName}>
              {displayName}
            </span>
            <span className="text-xs text-gray-400 uppercase flex-shrink-0">
              {isPdf ? "PDF" : isDocx ? fileType.toUpperCase() : "DOC"}
            </span>
          </div>
        </div>
        <div className="flex flex-col items-center justify-center py-12 bg-blue-50 rounded-b-lg border-x border-b border-blue-200" style={{ minHeight: "300px" }}>
          <FileText className="h-12 w-12 text-blue-400 mb-4" />
          <p className="text-sm text-gray-700 mb-2 font-medium">Document Preview Not Available</p>
          <p className="text-xs text-gray-500 mb-4 text-center max-w-xs">
            This document is stored externally and cannot be previewed inline. You can download or open it in a new tab.
          </p>
          <div className="flex gap-3">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <ExternalLink className="h-4 w-4" />
              Open in New Tab
            </a>
            <a
              href={url}
              download={safeFileName}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              <Download className="h-4 w-4" />
              Download
            </a>
          </div>
        </div>
      </div>
    );
  }

  // Loading state
  if (isLoading) {
    return (
      <div className={`flex flex-col ${className}`}>
        <div className="flex items-center justify-between p-3 bg-gray-50 border-b rounded-t-lg">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className={`h-5 w-5 flex-shrink-0 ${isPdf ? "text-red-500" : "text-blue-500"}`} />
            <span className="text-sm font-medium text-gray-700 truncate" title={displayName}>
              {displayName}
            </span>
            <span className="text-xs text-gray-400 uppercase flex-shrink-0">
              {isPdf ? "PDF" : isDocx ? fileType.toUpperCase() : "DOC"}
            </span>
          </div>
        </div>
        <div className="flex flex-col items-center justify-center py-12 bg-gray-50 rounded-b-lg border-x border-b" style={{ minHeight: "600px" }}>
          <Loader2 className="h-8 w-8 animate-spin text-blue-500 mb-3" />
          <p className="text-sm text-gray-600">Loading {isPdf ? "PDF" : "document"}...</p>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className={`flex flex-col ${className}`}>
        <div className="flex items-center justify-between p-3 bg-gray-50 border-b rounded-t-lg">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className={`h-5 w-5 flex-shrink-0 ${isPdf ? "text-red-500" : "text-blue-500"}`} />
            <span className="text-sm font-medium text-gray-700 truncate" title={displayName}>
              {displayName}
            </span>
          </div>
        </div>
        <div className="flex flex-col items-center justify-center py-12 bg-red-50 rounded-b-lg border-x border-b border-red-200" style={{ minHeight: "300px" }}>
          <AlertCircle className="h-8 w-8 text-red-500 mb-3" />
          <p className="text-sm text-red-600 mb-2">Failed to load document</p>
          <p className="text-xs text-red-500 mb-4">{error}</p>
          <div className="flex gap-3">
            <button
              onClick={fetchAndCache}
              className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors"
            >
              Try Again
            </button>
            <a
              href={downloadUrl}
              download={safeFileName}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              <Download className="h-4 w-4" />
              Download
            </a>
          </div>
        </div>
      </div>
    );
  }

  // For DOCX/DOC files, display inline using iframe with cached blob
  if (isDocx) {
    return (
      <div className={`flex flex-col ${className}`}>
        {/* Header with file info */}
        <div className="flex items-center justify-between p-3 bg-gray-50 border-b rounded-t-lg">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-5 w-5 text-blue-500 flex-shrink-0" />
            <span className="text-sm font-medium text-gray-700 truncate" title={displayName}>
              {displayName}
            </span>
            <span className="text-xs text-gray-400 uppercase flex-shrink-0">
              {fileType}
            </span>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={openInNewTab}
              className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
              title="Open in new tab"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <a
              href={downloadUrl}
              download={safeFileName}
              className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
              title="Download"
            >
              <Download className="h-4 w-4" />
            </a>
          </div>
        </div>

        {/* Document viewer using iframe with cached blob */}
        <div className="relative bg-white rounded-b-lg overflow-hidden border-x border-b" style={{ minHeight: "600px" }}>
          <iframe
            src={blobUrl || fetchUrl}
            className="w-full border-0"
            style={{ height: "600px" }}
            title={displayName}
          />
        </div>
      </div>
    );
  }

  // PDF Viewer - using native browser support via object tag with cached blob
  if (blobUrl) {
    return (
      <div className={`flex flex-col ${className}`}>
        {/* Header with file info and controls */}
        <div className="flex items-center justify-between p-3 bg-gray-50 border-b rounded-t-lg">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-5 w-5 text-red-500 flex-shrink-0" />
            <span className="text-sm font-medium text-gray-700 truncate" title={displayName}>
              {displayName}
            </span>
            <span className="text-xs text-gray-400 uppercase flex-shrink-0">PDF</span>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={openInNewTab}
              className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
              title="Open in new tab"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <a
              href={downloadUrl}
              download={safeFileName}
              className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
              title="Download"
            >
              <Download className="h-4 w-4" />
            </a>
          </div>
        </div>

        {/* PDF Document viewer using native browser support */}
        <div className="relative bg-gray-200 rounded-b-lg overflow-hidden" style={{ minHeight: "600px" }}>
          <object
            data={blobUrl}
            type="application/pdf"
            className="w-full border-0"
            style={{ height: "600px" }}
          >
            {/* Fallback for browsers that don't support object tag for PDFs */}
            <div className="flex flex-col items-center justify-center p-12">
              <AlertCircle className="h-12 w-12 text-gray-400 mb-4" />
              <p className="text-gray-600 mb-4">Unable to display PDF in browser</p>
              <div className="flex gap-3">
                <button
                  onClick={openInNewTab}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open in New Tab
                </button>
                <a
                  href={downloadUrl}
                  download={safeFileName}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
                >
                  <Download className="h-4 w-4" />
                  Download
                </a>
              </div>
            </div>
          </object>
        </div>
      </div>
    );
  }

  // Fallback when nothing works
  return (
    <div className={`flex flex-col ${className}`}>
      <div className="flex items-center justify-between p-3 bg-gray-50 border-b rounded-t-lg">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="h-5 w-5 text-gray-500 flex-shrink-0" />
          <span className="text-sm font-medium text-gray-700 truncate" title={displayName}>
            {displayName}
          </span>
        </div>
      </div>
      <div className="flex flex-col items-center justify-center py-12 bg-gray-50 rounded-b-lg border-x border-b">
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
    </div>
  );
}

// Utility to clear the document cache (can be called on logout or when needed)
export function clearDocumentCache() {
  documentBlobCache.forEach((url) => URL.revokeObjectURL(url));
  documentBlobCache.clear();
}
