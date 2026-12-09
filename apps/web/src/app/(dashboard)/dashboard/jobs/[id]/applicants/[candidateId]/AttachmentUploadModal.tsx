"use client";

import { useState, useRef } from "react";
import { X, FileText, Upload, Loader2 } from "lucide-react";
import { ATTACHMENT_ACCEPT, ATTACHMENT_TYPES_LABEL, attachmentError } from "@/lib/attachment-types";

export default function AttachmentUploadModal({
  applicationId,
  onClose,
  onSuccess,
}: {
  applicationId: string;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}) {
  const [displayName, setDisplayName] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const problem = attachmentError(file);
      if (problem) {
        setError(problem);
        return;
      }
      setSelectedFile(file);
      if (!displayName) {
        setDisplayName(file.name.replace(/\.[^.]+$/, ""));
      }
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile || !displayName.trim()) return;

    setIsUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("displayName", displayName.trim());

      const res = await fetch(`/api/applications/${applicationId}/attachments`, {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        await onSuccess();
        onClose();
      } else {
        const data = await res.json();
        setError(data.error || "Failed to upload file");
      }
    } catch (err) {
      console.error("Upload failed:", err);
      setError("An error occurred. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-modal">
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <h2 className="text-lg font-semibold text-ink">Upload Attachment</h2>
          <button
            onClick={onClose}
            className="text-ink-soft hover:text-ink-muted p-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-ink mb-2">
              Select file <span className="text-red-500">*</span>
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept={ATTACHMENT_ACCEPT}
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full px-4 py-6 border-2 border-dashed border-line rounded-lg hover:border-line transition-colors flex flex-col items-center gap-2"
            >
              {selectedFile ? (
                <>
                  <FileText className="w-8 h-8 text-emerald-600" />
                  <span className="text-sm font-medium text-ink">{selectedFile.name}</span>
                  <span className="text-xs text-ink-muted">
                    {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                  </span>
                </>
              ) : (
                <>
                  <Upload className="w-8 h-8 text-ink-soft" />
                  <span className="text-sm text-ink-muted">Click to select a file</span>
                  <span className="text-xs text-ink-soft">{ATTACHMENT_TYPES_LABEL}, up to 10MB</span>
                </>
              )}
            </button>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1">
              Display Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g., Resume, Recommendation Letter, Portfolio"
              className="w-full px-3 py-2 border border-line rounded-lg focus:ring-2 focus:ring-ink/10 focus:border-ink/30"
            />
            <p className="text-xs text-ink-muted mt-1">
              This name will be shown in the attachments list
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-line bg-surface rounded-b-lg">
          <button
            onClick={onClose}
            disabled={isUploading}
            className="px-4 py-2 text-ink border border-line rounded-lg hover:bg-surface disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleUpload}
            disabled={!selectedFile || !displayName.trim() || isUploading}
            className="px-4 py-2 bg-ink text-white rounded-lg hover:bg-ink/85 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isUploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                Upload
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
