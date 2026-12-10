"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { AlertCircle, FileText, Loader2, Upload, X } from "lucide-react";
import { clsx } from "clsx";
import { Select } from "@/components/ui/Select";
import { useDialog } from "@/hooks/useDialog";
import { LinkedInField } from "@/components/forms/ContactFields";
import { normalizeLinkedInUrl } from "@/lib/linkedin";
import { COUNTRY_CALLING_CODES, DEFAULT_CALLING_CODE, isInternationalPhone, joinPhone, phoneHint } from "@/lib/phone";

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
const MIN_LOCATION_LENGTH = 2;

const CALLING_CODE_OPTIONS = COUNTRY_CALLING_CODES.map((c) => ({ value: c.code, label: `${c.flag} ${c.code}` }));

type FieldKey = "fullName" | "email" | "phone" | "location" | "linkedinUrl" | "cv";

/**
 * Add a candidate by hand: contact details plus the CV file.
 * The CV is stored as uploaded and opened from the candidate's page. Nothing is extracted from it.
 */
export default function AddCandidateModal({ isOpen, onClose, onSuccess, jobId }: AddCandidateModalProps) {
  const dialogRef = useDialog(onClose, { open: isOpen });
  const [form, setForm] = useState(EMPTY_FORM);
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [callingCode, setCallingCode] = useState<string>(DEFAULT_CALLING_CODE);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const update = (key: keyof typeof EMPTY_FORM) => (e: ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const selectFile = (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!ALLOWED_EXTENSIONS.includes(ext)) return setError("The CV must be a PDF, DOC or DOCX file.");
    if (file.size > MAX_FILE_SIZE) return setError("The CV must be 10MB or smaller.");
    setError(null);
    setFieldErrors((prev) => ({ ...prev, cv: undefined }));
    setCvFile(file);
    // Most CVs are saved as the person's name; use it when the name is still empty
    setForm((prev) => (prev.fullName ? prev : { ...prev, fullName: nameFromFileName(file.name) }));
  };

  const handleClose = () => {
    setForm(EMPTY_FORM);
    setCvFile(null);
    setCallingCode(DEFAULT_CALLING_CODE);
    setFieldErrors({});
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const phone = joinPhone(callingCode, form.phone);
    const problems: Partial<Record<FieldKey, string>> = {};
    if (form.fullName.trim().length < 2) problems.fullName = "Enter their full name.";
    if (!EMAIL_PATTERN.test(form.email.trim())) problems.email = "Enter a valid email.";
    if (!isInternationalPhone(phone)) problems.phone = phoneHint(callingCode);
    if (form.location.trim().length < MIN_LOCATION_LENGTH) problems.location = "Enter the city and country.";
    const linkedinUrl = form.linkedinUrl.trim() ? normalizeLinkedInUrl(form.linkedinUrl) : "";
    if (linkedinUrl === null) problems.linkedinUrl = "Enter their LinkedIn profile name, like omar-haddad.";
    if (!cvFile) problems.cv = "Attach their CV.";
    setFieldErrors(problems);
    if (Object.keys(problems).length > 0) return setError(null);

    setSubmitting(true);
    setError(null);
    try {
      const body = new FormData();
      for (const [key, value] of Object.entries({ ...form, phone, linkedinUrl: linkedinUrl ?? "" })) {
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

          <div>
            <p className="mb-1.5 text-sm font-medium text-ink">
              CV <span className="text-ink">*</span>
            </p>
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
                  isDragging ? "border-ink bg-surface" : fieldErrors.cv ? "border-red-300 bg-red-50/40" : "border-line bg-surface/60 hover:border-n-400"
                )}
              >
                <Upload className="mb-2 h-6 w-6 text-n-500" />
                <p className="text-sm font-medium text-ink">Drop the CV here or click to choose</p>
                <p className="mt-1 text-xs text-n-500">PDF, DOC or DOCX, up to 10MB</p>
              </div>
            )}
            {fieldErrors.cv && <FieldError id="cand-cv-error">{fieldErrors.cv}</FieldError>}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={(e) => selectFile(e.target.files?.[0])}
              className="hidden"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="cand-name" label="Full name" required value={form.fullName} onChange={update("fullName")} autoComplete="off" error={fieldErrors.fullName} />
            <TextField id="cand-email" label="Email" required type="email" value={form.email} onChange={update("email")} autoComplete="off" error={fieldErrors.email} />
            <div>
              <label htmlFor="cand-phone" className="mb-1.5 block text-sm font-medium text-ink">
                Phone <span className="text-ink">*</span>
              </label>
              <div className="flex gap-2">
                <Select aria-label="Country code" value={callingCode} onChange={setCallingCode} options={CALLING_CODE_OPTIONS} className="!h-12 w-[124px] shrink-0 !rounded-lg" />
                <input
                  id="cand-phone"
                  type="tel"
                  inputMode="tel"
                  placeholder={COUNTRY_CALLING_CODES.find((c) => c.code === callingCode)?.example ?? "Phone number"}
                  value={form.phone}
                  onChange={update("phone")}
                  aria-invalid={!!fieldErrors.phone}
                  aria-describedby={fieldErrors.phone ? "cand-phone-error" : undefined}
                  className={clsx("input min-w-0 flex-1", fieldErrors.phone && "!border-red-300")}
                />
              </div>
              {fieldErrors.phone && <FieldError id="cand-phone-error">{fieldErrors.phone}</FieldError>}
            </div>
            <TextField id="cand-location" label="Location" required placeholder="Riyadh, Saudi Arabia" value={form.location} onChange={update("location")} error={fieldErrors.location} />
            <TextField id="cand-title" label="Current title" value={form.currentTitle} onChange={update("currentTitle")} />
            <LinkedInField
              id="cand-linkedin"
              value={form.linkedinUrl}
              onChange={(handle) => {
                setForm((prev) => ({ ...prev, linkedinUrl: handle }));
                setFieldErrors((prev) => ({ ...prev, linkedinUrl: undefined }));
              }}
              error={fieldErrors.linkedinUrl}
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

function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1.5 text-[13px] text-red-700">
      {children}
    </p>
  );
}

/** "Syed_Arfan_Hussain_Resume.pdf" becomes "Syed Arfan Hussain" */
function nameFromFileName(fileName: string): string {
  const base = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_\-.]+/g, " ")
    .replace(/\b(cv|resume|résumé|curriculum vitae|updated|final|\d{2,4})\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return base.length >= 2 ? base : "";
}

function TextField({
  id,
  label,
  required,
  error,
  ...inputProps
}: { id: string; label: string; required?: boolean; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label} {required && <span className="text-ink">*</span>}
      </label>
      <input
        id={id}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={clsx("input", error && "!border-red-300")}
        {...inputProps}
      />
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}
