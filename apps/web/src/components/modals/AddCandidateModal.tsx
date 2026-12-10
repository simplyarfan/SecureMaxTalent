"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { AlertCircle, FileText, Loader2, Upload, X } from "lucide-react";
import { clsx } from "clsx";
import { useDialog } from "@/hooks/useDialog";

interface AddCandidateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (candidateId: string) => void;
  /** When set, the candidate is also added to this job's pipeline. */
  jobId?: string;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_EXTENSIONS = ["pdf", "doc", "docx"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EMPTY_FORM = { fullName: "", email: "", phone: "", location: "", currentTitle: "", linkedinUrl: "" };

/**
 * Add a candidate by hand: contact details plus the CV file.
 * The CV is stored as uploaded and opened from the candidate's page. Nothing is extracted from it.
 */
export default function AddCandidateModal({ isOpen, onClose, onSuccess, jobId }: AddCandidateModalProps) {
  const dialogRef = useDialog(onClose, { open: isOpen });
  const [form, setForm] = useState(EMPTY_FORM);
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const update = (key: keyof typeof EMPTY_FORM) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const selectFile = (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!ALLOWED_EXTENSIONS.includes(ext)) return setError("The CV must be a PDF, DOC or DOCX file.");
    if (file.size > MAX_FILE_SIZE) return setError("The CV must be 10MB or smaller.");
    setError(null);
    setCvFile(file);
  };

  const handleClose = () => {
    setForm(EMPTY_FORM);
    setCvFile(null);
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.fullName.trim().length < 2) return setError("Full name is required.");
    if (!EMAIL_PATTERN.test(form.email.trim())) return setError("A valid email is required.");

    setSubmitting(true);
    setError(null);
    try {
      const body = new FormData();
      for (const [key, value] of Object.entries(form)) {
        if (value.trim()) body.append(key, value.trim());
      }
      if (jobId) body.append("jobId", jobId);
      if (cvFile) body.append("cv", cvFile);

      const response = await fetch("/api/candidates", { method: "POST", body });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Failed to add candidate");

      onSuccess(data.data.id);
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add candidate");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" ref={dialogRef} role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={handleClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-candidate-title"
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-modal"
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div>
            <h2 id="add-candidate-title" className="text-lg font-semibold text-ink">
              Add candidate
            </h2>
            <p className="text-sm text-n-500">
              {jobId ? "They'll be added to this job as a new applicant." : "They'll be added to your talent pool."}
            </p>
          </div>
          <button onClick={handleClose} aria-label="Close" className="rounded-lg p-2 transition-colors hover:bg-surface">
            <X className="h-5 w-5 text-n-500" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-5 p-6">
          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="cand-name" label="Full name" required value={form.fullName} onChange={update("fullName")} autoComplete="off" />
            <TextField id="cand-email" label="Email" required type="email" value={form.email} onChange={update("email")} autoComplete="off" />
            <TextField id="cand-phone" label="Phone" type="tel" value={form.phone} onChange={update("phone")} />
            <TextField id="cand-location" label="Location" value={form.location} onChange={update("location")} />
            <TextField id="cand-title" label="Current title" value={form.currentTitle} onChange={update("currentTitle")} />
            <TextField id="cand-linkedin" label="LinkedIn URL" type="url" value={form.linkedinUrl} onChange={update("linkedinUrl")} />
          </div>

          <div>
            <p className="mb-1.5 text-sm font-medium text-ink">CV</p>
            {cvFile ? (
              <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3.5">
                <FileText className="h-5 w-5 flex-shrink-0 text-ink" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{cvFile.name}</p>
                  <p className="text-xs text-n-500">{(cvFile.size / 1024 / 1024).toFixed(1)} MB</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCvFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  aria-label="Remove CV"
                  className="rounded-lg p-1.5 text-n-500 hover:bg-white hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e: DragEvent<HTMLDivElement>) => {
                  e.preventDefault();
                  setIsDragging(false);
                  selectFile(e.dataTransfer.files?.[0]);
                }}
                className={clsx(
                  "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-7 text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                  isDragging ? "border-ink bg-surface" : "border-line bg-surface/60 hover:border-n-400"
                )}
              >
                <Upload className="mb-2 h-6 w-6 text-n-500" />
                <p className="text-sm font-medium text-ink">Drop the CV here or click to choose</p>
                <p className="mt-1 text-xs text-n-500">PDF, DOC or DOCX, up to 10MB</p>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={(e) => selectFile(e.target.files?.[0])}
              className="hidden"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-line pt-5">
            <button type="button" onClick={handleClose} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn btn-primary">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Adding…" : "Add candidate"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TextField({
  id,
  label,
  required,
  ...inputProps
}: { id: string; label: string; required?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label} {required && <span className="text-ink">*</span>}
      </label>
      <input id={id} className="input" {...inputProps} />
    </div>
  );
}
