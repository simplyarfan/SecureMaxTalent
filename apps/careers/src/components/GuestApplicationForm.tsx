"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, FileText, Loader2, Upload, X } from "lucide-react";
import { clsx } from "clsx";
import {
  ApplicantDetailsFields,
  type ApplicantDetailsValue,
} from "@/components/ApplicantDetailsFields";
import { validateApplicantDetails } from "@/lib/applicant-details";
import { DEFAULT_CALLING_CODE, joinPhone } from "@/lib/phone";

interface GuestApplicationFormProps {
  jobId: string;
  jobTitle: string;
  companyName: string;
  source?: string;
  onSuccess: (data: { applicationId: string; jobTitle: string; companyName: string }) => void;
  onCancel: () => void;
}

interface FormErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  cv?: string;
  additionalNote?: string;
  submit?: string;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_NOTE_LENGTH = 2000;
const ALLOWED_EXTENSIONS = ["pdf", "doc", "docx"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatFileSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Apply without an account: contact details plus the CV file.
 * The CV is sent as-is. Nothing is read from it in the browser or on the server.
 */
export function GuestApplicationForm({ jobId, source, onSuccess, onCancel }: GuestApplicationFormProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [details, setDetails] = useState<ApplicantDetailsValue>({
    callingCode: DEFAULT_CALLING_CODE,
    localNumber: "",
    location: "",
    linkedinUrl: "",
  });
  const [additionalNote, setAdditionalNote] = useState("");
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Set when this email already applied for the job or already has an account
  const [signInReason, setSignInReason] = useState<"applied" | "account" | null>(null);

  const checkEmail = async () => {
    const value = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(value)) return;
    try {
      const res = await fetch("/api/careers/apply/guest/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, email: value }),
      });
      const json = (await res.json()) as { success: boolean; data?: { status: "ok" | "applied" | "account" } };
      const status = json.data?.status;
      setSignInReason(status === "applied" || status === "account" ? status : null);
    } catch {
      // The check only saves time; the server checks again on submit
    }
  };
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectFile = (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setErrors((prev) => ({ ...prev, cv: "Please upload a PDF, DOC or DOCX file" }));
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setErrors((prev) => ({ ...prev, cv: "File size exceeds the 10MB limit" }));
      return;
    }
    setCvFile(file);
    setErrors((prev) => ({ ...prev, cv: undefined }));
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => selectFile(e.target.files?.[0]);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    selectFile(e.dataTransfer.files?.[0]);
  };

  const removeFile = () => {
    setCvFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (fullName.trim().length < 2) next.fullName = "Please enter your full name";
    if (!EMAIL_PATTERN.test(email.trim())) next.email = "Please enter a valid email address";
    const checked = validateApplicantDetails({
      phone: joinPhone(details.callingCode, details.localNumber),
      location: details.location,
      linkedinUrl: details.linkedinUrl,
    });
    if ("errors" in checked) Object.assign(next, checked.errors);
    if (!cvFile) next.cv = "Please attach your CV";
    if (additionalNote.length > MAX_NOTE_LENGTH) next.additionalNote = `Keep your note under ${MAX_NOTE_LENGTH} characters`;
    return next;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0 || !cvFile) return;

    setIsSubmitting(true);
    try {
      const body = new FormData();
      body.append("jobId", jobId);
      body.append("fullName", fullName.trim());
      body.append("email", email.trim().toLowerCase());
      body.append("phone", joinPhone(details.callingCode, details.localNumber));
      body.append("location", details.location.trim());
      if (details.linkedinUrl.trim()) body.append("linkedinUrl", details.linkedinUrl.trim());
      if (additionalNote.trim()) body.append("additionalNote", additionalNote.trim());
      if (source) body.append("source", source);
      body.append("cv", cvFile);

      const response = await fetch("/api/careers/apply/guest", { method: "POST", body });
      const result = await response.json();
      if (!response.ok || !result.success) {
        if (result.code === "ALREADY_APPLIED") setSignInReason("applied");
        if (result.code === "ACCOUNT_EXISTS") setSignInReason("account");
        throw new Error(result.error || "Failed to submit application");
      }

      onSuccess({
        applicationId: result.data.applicationId,
        jobTitle: result.data.jobTitle,
        companyName: result.data.companyName,
      });
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : "Failed to submit application" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {errors.submit && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span>{errors.submit}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="guest-name" label="Full name" required error={errors.fullName}>
          <input
            id="guest-name"
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            aria-invalid={!!errors.fullName}
            aria-describedby={errors.fullName ? "guest-name-error" : undefined}
            className="input"
          />
        </Field>
        <Field id="guest-email" label="Email" required error={errors.email}>
          <input
            id="guest-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setSignInReason(null);
            }}
            onBlur={checkEmail}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "guest-email-error" : undefined}
            className="input"
          />
        </Field>
      </div>

      {signInReason && (
        <div role="status" className="rounded-xl border border-line bg-surface p-3.5 text-sm text-ink">
          {signInReason === "applied"
            ? "You've already applied for this job with this email. "
            : "You already have an account with this email. "}
          <Link
            href={`/portal/login?returnUrl=${encodeURIComponent(signInReason === "applied" ? "/portal" : `/jobs/${jobId}`)}`}
            className="font-medium underline underline-offset-2"
          >
            {signInReason === "applied" ? "Sign in to see it" : "Sign in to apply"}
          </Link>
        </div>
      )}

      <ApplicantDetailsFields
        idPrefix="guest"
        value={details}
        onChange={(next) => {
          setDetails(next);
          setErrors((prev) => ({ ...prev, phone: undefined, location: undefined, linkedinUrl: undefined }));
        }}
        errors={errors}
      />

      <div>
        <p className="mb-1.5 text-sm font-medium text-ink">
          CV <span className="text-primary-600">*</span>
        </p>
        {cvFile ? (
          <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3.5">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-white ring-1 ring-line">
              <FileText className="h-5 w-5 text-ink" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{cvFile.name}</p>
              <p className="text-xs text-n-500">{formatFileSize(cvFile.size)}</p>
            </div>
            <button
              type="button"
              onClick={removeFile}
              aria-label="Remove CV"
              className="rounded-lg p-1.5 text-n-500 transition-colors hover:bg-white hover:text-ink"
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
            onDrop={handleDrop}
            aria-describedby={errors.cv ? "guest-cv-error" : undefined}
            className={clsx(
              "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-7 text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ink",
              errors.cv
                ? "border-red-300 bg-red-50"
                : isDragging
                  ? "border-ink bg-surface"
                  : "border-line bg-surface/60 hover:border-n-400"
            )}
          >
            <Upload className="mb-2 h-6 w-6 text-n-500" />
            <p className="text-sm font-medium text-ink">Drop your CV here or click to choose a file</p>
            <p className="mt-1 text-xs text-n-500">PDF, DOC or DOCX, up to 10MB</p>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={handleFileChange}
          className="hidden"
        />
        {errors.cv && (
          <p id="guest-cv-error" role="alert" className="mt-1.5 text-sm text-red-600">
            {errors.cv}
          </p>
        )}
      </div>

      <Field id="guest-note" label="Anything you'd like us to know?" hint="Optional" error={errors.additionalNote}>
        <textarea
          id="guest-note"
          rows={3}
          maxLength={MAX_NOTE_LENGTH}
          value={additionalNote}
          onChange={(e) => setAdditionalNote(e.target.value)}
          className="input-area"
        />
      </Field>

      <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row">
        <button type="button" onClick={onCancel} className="btn btn-secondary flex-1">
          Cancel
        </button>
        <button type="submit" disabled={isSubmitting} className="btn btn-primary flex-1">
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Submitting…
            </>
          ) : (
            "Submit application"
          )}
        </button>
      </div>

      <p className="border-t border-line pt-4 text-center text-xs text-n-500">
        Want to track your application?{" "}
        <a
          href={`/portal/login?returnUrl=${encodeURIComponent(`/jobs/${jobId}`)}`}
          className="font-medium text-ink underline underline-offset-2"
        >
          Create a free account
        </a>
      </p>
    </form>
  );
}

function Field({
  id,
  label,
  hint,
  required,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-sm font-medium text-ink">
        <span>
          {label} {required && <span className="text-primary-600">*</span>}
        </span>
        {hint && <span className="text-xs font-normal text-n-500">{hint}</span>}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
