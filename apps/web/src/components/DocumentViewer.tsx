"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Download, FileText, Loader2, Maximize2 } from "lucide-react";

type Preview =
  | { kind: "pdf"; src: string }
  | { kind: "image"; src: string }
  | { kind: "html"; html: string }
  | { kind: "none"; reason: string };

// Previews are kept for the session so reopening a CV is instant.
const previewCache = new Map<string, Preview>();

interface DocumentViewerProps {
  /** A stored file URL. `/api/files/...` URLs are previewed; anything else is offered as a link. */
  url?: string | null;
  fileName?: string;
  className?: string;
  /** Document, attachment or storage id served by /api/files. Preferred over url. */
  documentId?: string;
  /** Height of the preview area in pixels. */
  /** Pixels, or any CSS length such as "80vh". */
  height?: number | string;
}

/** Turn whatever we were given into the app's own file endpoints. */
function resolveEndpoints(documentId?: string, url?: string | null) {
  if (documentId) {
    const base = `/api/files/${encodeURIComponent(documentId)}`;
    return { viewUrl: `${base}?view=true`, downloadUrl: `${base}?download=true` };
  }
  if (url?.startsWith("/api/files/")) {
    const base = url.split("?")[0];
    return { viewUrl: `${base}?view=true`, downloadUrl: `${base}?download=true` };
  }
  // Files the app serves itself (same origin) can be previewed directly
  if (url?.startsWith("/") && !url.startsWith("//")) {
    return { viewUrl: url, downloadUrl: url };
  }
  return null;
}

/**
 * Shows a stored CV or attachment inside the app.
 * PDFs use the browser's viewer, Word files are shown as converted HTML in a
 * sandboxed frame, images inline. Anything else gets a download button.
 */
export function DocumentViewer({ url, fileName, className = "", documentId, height = 640 }: DocumentViewerProps) {
  const endpoints = resolveEndpoints(documentId, url);
  const displayName = fileName || "Document";
  const cacheKey = endpoints?.viewUrl ?? url ?? "";

  const [preview, setPreview] = useState<Preview | null>(() => previewCache.get(cacheKey) ?? null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(!previewCache.has(cacheKey) && !!endpoints);

  const load = useCallback(async () => {
    if (!endpoints) return;
    const cached = previewCache.get(cacheKey);
    if (cached) {
      setPreview(cached);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(endpoints.viewUrl, { credentials: "include" });
      const contentType = response.headers.get("Content-Type") || "";

      let next: Preview;
      if (response.status === 415) {
        next = { kind: "none", reason: "This file type can't be previewed. Download it to open it." };
      } else if (!response.ok) {
        const body = contentType.includes("application/json") ? await response.json().catch(() => null) : null;
        throw new Error(body?.error || `The file couldn't be loaded (${response.status}).`);
      } else if (contentType.includes("text/html")) {
        next = { kind: "html", html: await response.text() };
      } else if (contentType.includes("application/pdf")) {
        next = { kind: "pdf", src: URL.createObjectURL(await response.blob()) };
      } else if (contentType.startsWith("image/")) {
        next = { kind: "image", src: URL.createObjectURL(await response.blob()) };
      } else {
        next = { kind: "none", reason: "This file type can't be previewed. Download it to open it." };
      }

      previewCache.set(cacheKey, next);
      setPreview(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The file couldn't be loaded.");
    } finally {
      setIsLoading(false);
    }
    // endpoints is derived from cacheKey's inputs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  useEffect(() => {
    load();
  }, [load]);

  const downloadHref = endpoints?.downloadUrl ?? url ?? undefined;
  const openHref = preview?.kind === "pdf" || preview?.kind === "image" ? preview.src : endpoints?.viewUrl ?? url ?? undefined;

  return (
    <div className={`flex flex-col overflow-hidden rounded-xl border border-line bg-white ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 flex-shrink-0 text-n-500" />
          <span className="truncate text-sm font-medium text-ink" title={displayName}>
            {displayName}
          </span>
        </div>
        <div className="flex flex-shrink-0 items-center gap-1">
          {openHref && preview && preview.kind !== "none" && (
            <a
              href={openHref}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md p-1.5 text-n-500 transition-colors hover:bg-white hover:text-ink"
              title="Open in new tab"
              aria-label="Open in new tab"
            >
              <Maximize2 className="h-4 w-4" />
            </a>
          )}
          {downloadHref && (
            <a
              href={downloadHref}
              download={displayName}
              className="rounded-md p-1.5 text-n-500 transition-colors hover:bg-white hover:text-ink"
              title="Download"
              aria-label="Download"
            >
              <Download className="h-4 w-4" />
            </a>
          )}
        </div>
      </div>

      {!endpoints ? (
        <Message
          height={height}
          title="Preview not available"
          body="This file is stored outside the app. Use the download button to open it."
          downloadHref={downloadHref}
        />
      ) : isLoading ? (
        <div className="flex flex-col items-center justify-center bg-surface/50" style={{ height }}>
          <Loader2 className="mb-3 h-6 w-6 animate-spin text-n-500" />
          <p className="text-sm text-n-600">Loading {displayName}…</p>
        </div>
      ) : error ? (
        <Message height={height} title="Couldn't load this file" body={error} downloadHref={downloadHref} onRetry={load} tone="error" />
      ) : preview?.kind === "pdf" ? (
        <iframe src={preview.src} title={displayName} className="w-full border-0 bg-n-100" style={{ height }} />
      ) : preview?.kind === "html" ? (
        // sandbox="" blocks scripts, forms and navigation inside the converted document
        <iframe srcDoc={preview.html} sandbox="" title={displayName} className="w-full border-0" style={{ height }} />
      ) : preview?.kind === "image" ? (
        <div className="flex items-center justify-center overflow-auto bg-surface/50 p-4" style={{ height }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview.src} alt={displayName} className="max-h-full max-w-full object-contain" />
        </div>
      ) : (
        <Message
          height={height}
          title="Preview not available"
          body={preview?.kind === "none" ? preview.reason : "This file can't be previewed."}
          downloadHref={downloadHref}
        />
      )}
    </div>
  );
}

function Message({
  height,
  title,
  body,
  downloadHref,
  onRetry,
  tone = "neutral",
}: {
  height: number | string;
  title: string;
  body: string;
  downloadHref?: string;
  onRetry?: () => void;
  tone?: "neutral" | "error";
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 text-center" style={{ minHeight: typeof height === "number" ? Math.min(height, 320) : 320 }}>
      <AlertCircle className={tone === "error" ? "mb-3 h-7 w-7 text-red-500" : "mb-3 h-7 w-7 text-n-400"} />
      <p className="text-sm font-medium text-ink">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-n-600">{body}</p>
      <div className="mt-4 flex gap-2">
        {onRetry && (
          <button type="button" onClick={onRetry} className="btn btn-secondary text-sm">
            Try again
          </button>
        )}
        {downloadHref && (
          <a href={downloadHref} download className="btn btn-primary text-sm">
            <Download className="h-4 w-4" />
            Download
          </a>
        )}
      </div>
    </div>
  );
}

export default DocumentViewer;
