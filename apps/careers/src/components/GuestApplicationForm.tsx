"use client";

import { useState, useRef, useEffect, FormEvent, ChangeEvent } from "react";
import {
  User,
  Mail,
  FileText,
  Upload,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  MessageSquare,
  AlertTriangle,
  FileSearch,
  ArrowLeft,
} from "lucide-react";
import { clsx } from "clsx";
import mammoth from "mammoth";
import { CVReviewPane } from "@apex-talent/ui";
import type { CVParsedData } from "@apex-talent/ui";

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
  cv?: string;
  additionalNote?: string;
  submit?: string;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_NOTE_LENGTH = 2000;
const ALLOWED_FILE_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

type Step = "upload" | "review";

export function GuestApplicationForm({
  jobId,
  jobTitle,
  companyName,
  source,
  onSuccess,
  onCancel,
}: GuestApplicationFormProps) {
  const [step, setStep] = useState<Step>("upload");
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [additionalNote, setAdditionalNote] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // CV validation/parsing states
  type CVValidationStatus = "idle" | "validating" | "valid" | "invalid";
  const [cvValidationStatus, setCvValidationStatus] = useState<CVValidationStatus>("idle");
  const [cvValidationError, setCvValidationError] = useState<string | null>(null);

  // Parsed data for review step
  const [parsedData, setParsedData] = useState<CVParsedData | null>(null);

  // Preview states
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<"pdf" | "html" | null>(null);

  // Cleanup object URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const generatePreview = async (file: File) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);

    if (file.type === "application/pdf") {
      setPreviewUrl(URL.createObjectURL(file));
      setPreviewType("pdf");
    } else if (
      file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      file.type === "application/msword"
    ) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });
        const html = `<!DOCTYPE html><html><head><style>body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;line-height:1.6;color:#1f2937;max-width:100%;font-size:14px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #d1d5db;padding:6px 10px}h1,h2,h3{margin-top:1em}ul,ol{padding-left:1.5em}p{margin:0.5em 0}</style></head><body>${result.value}</body></html>`;
        const blob = new Blob([html], { type: "text/html" });
        setPreviewUrl(URL.createObjectURL(blob));
        setPreviewType("html");
      } catch {
        setPreviewUrl(null);
        setPreviewType(null);
      }
    } else {
      setPreviewUrl(null);
      setPreviewType(null);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      setErrors((prev) => ({ ...prev, cv: "File size exceeds 10MB limit" }));
      return;
    }

    // Validate file type
    if (!ALLOWED_FILE_TYPES.includes(file.type)) {
      setErrors((prev) => ({ ...prev, cv: "Please upload a PDF, DOC, or DOCX file" }));
      return;
    }

    setCvFile(file);
    setErrors((prev) => ({ ...prev, cv: undefined }));
    setCvValidationStatus("validating");
    setCvValidationError(null);

    // Generate preview and validate in parallel
    const previewPromise = generatePreview(file);

    try {
      const validationFormData = new FormData();
      validationFormData.append("cv", file);

      const [validationResponse] = await Promise.all([
        fetch("/api/careers/cv/validate", {
          method: "POST",
          body: validationFormData,
        }),
        previewPromise,
      ]);

      const validationResult = await validationResponse.json();

      if (!validationResponse.ok || !validationResult.success) {
        setCvValidationStatus("invalid");
        setCvValidationError(validationResult.error || "This doesn't appear to be a valid CV/resume");
        return;
      }

      // Validation passed — store parsed data
      setCvValidationStatus("valid");

      const parsed = validationResult.data?.parsed;
      if (parsed) {
        setParsedData({
          fullName: parsed.fullName || "",
          email: parsed.email || "",
          phone: parsed.phone || undefined,
          location: parsed.location || undefined,
          linkedinUrl: parsed.linkedinUrl || undefined,
          portfolioUrl: parsed.portfolioUrl || undefined,
          summary: parsed.summary || undefined,
          currentTitle: parsed.currentTitle || undefined,
          currentCompany: parsed.currentCompany || undefined,
          experienceYears: parsed.experienceYears || undefined,
          skills: parsed.skills || [],
          experience: (parsed.experience || []).map((exp: CVParsedData["experience"][number]) => ({
            title: exp.title || "",
            company: exp.company || "",
            location: exp.location,
            startDate: exp.startDate,
            endDate: exp.endDate,
            isCurrent: exp.isCurrent || false,
            description: exp.description,
            achievements: exp.achievements || [],
            skills: exp.skills || [],
          })),
          education: (parsed.education || []).map((edu: CVParsedData["education"][number]) => ({
            institution: edu.institution || "",
            degree: edu.degree,
            field: edu.field,
            startDate: edu.startDate,
            endDate: edu.endDate,
            grade: edu.grade,
            achievements: edu.achievements || [],
          })),
          certifications: (parsed.certifications || []).map((cert: CVParsedData["certifications"][number]) => ({
            name: cert.name || "",
            issuer: cert.issuer,
            issueDate: cert.issueDate,
            expiryDate: cert.expiryDate,
            credentialId: cert.credentialId,
            credentialUrl: cert.credentialUrl,
          })),
        });

        // Auto-advance to review step
        setStep("review");
      } else {
        // Validation passed but no parsed data — create empty parsed data with defaults
        setParsedData({
          fullName: "",
          email: "",
          skills: [],
          experience: [],
          education: [],
          certifications: [],
        });
        setStep("review");
      }
    } catch (error) {
      console.error("CV validation error:", error);
      // On network error, allow file but stay on upload step
      setCvValidationStatus("valid");
      setParsedData({
        fullName: "",
        email: "",
        skills: [],
        experience: [],
        education: [],
        certifications: [],
      });
      setStep("review");
    }
  };

  const removeFile = () => {
    setCvFile(null);
    setCvValidationStatus("idle");
    setCvValidationError(null);
    setParsedData(null);
    setStep("upload");
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setPreviewType(null);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async () => {
    if (!cvFile || !parsedData) return;

    // Validate required fields from parsed data
    const newErrors: FormErrors = {};
    if (!parsedData.fullName.trim()) {
      newErrors.fullName = "Full name is required";
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!parsedData.email.trim()) {
      newErrors.email = "Email address is required";
    } else if (!emailRegex.test(parsedData.email)) {
      newErrors.email = "Please enter a valid email address";
    }
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    try {
      const formDataToSend = new FormData();
      formDataToSend.append("jobId", jobId);
      formDataToSend.append("fullName", parsedData.fullName.trim());
      formDataToSend.append("email", parsedData.email.trim().toLowerCase());
      formDataToSend.append("cv", cvFile);
      formDataToSend.append("reviewedData", JSON.stringify(parsedData));

      if (additionalNote.trim()) {
        formDataToSend.append("additionalNote", additionalNote.trim());
      }
      if (source) {
        formDataToSend.append("source", source);
      }

      const response = await fetch("/api/careers/apply/guest", {
        method: "POST",
        body: formDataToSend,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to submit application");
      }

      onSuccess({
        applicationId: result.data.applicationId,
        jobTitle: result.data.jobTitle,
        companyName: result.data.companyName,
      });
    } catch (err) {
      setErrors({
        submit: err instanceof Error ? err.message : "Failed to submit application",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ─── Step 1: Upload ──────────────────────────────────────────
  if (step === "upload") {
    return (
      <div className="space-y-5">
        {/* Submit Error */}
        {errors.submit && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600 flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            {errors.submit}
          </div>
        )}

        <div className="text-center py-2">
          <p className="text-sm text-slate-600">
            Upload your CV to get started. We&apos;ll extract your details so you can review them before applying.
          </p>
        </div>

        {/* CV Upload */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            CV / Resume <span className="text-red-500">*</span>
          </label>

          {cvFile ? (
            <div
              className={clsx(
                "p-4 border rounded-lg overflow-hidden",
                cvValidationStatus === "validating" && "bg-primary/5 border-primary/30",
                cvValidationStatus === "valid" && "bg-green-50 border-green-200",
                cvValidationStatus === "invalid" && "bg-red-50 border-red-200"
              )}
            >
              {/* Validation in progress */}
              {cvValidationStatus === "validating" && (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <FileSearch className="w-6 h-6 text-primary animate-pulse" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate max-w-[200px]">
                        {cvFile.name}
                      </p>
                      <p className="text-xs text-primary">Analyzing your CV...</p>
                    </div>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                    <div className="bg-primary h-1.5 rounded-full animate-pulse w-2/3" />
                  </div>
                </div>
              )}

              {/* Validation failed */}
              {cvValidationStatus === "invalid" && (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="w-6 h-6 text-red-500 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-red-900 truncate max-w-[200px]">
                        {cvFile.name}
                      </p>
                      <p className="text-xs text-red-600">
                        {cvValidationError || "This doesn't appear to be a valid CV"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={removeFile}
                    className="w-full py-2 text-sm font-medium text-red-700 bg-red-100 hover:bg-red-200 rounded-lg transition-colors"
                  >
                    Choose Different File
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div
              onClick={() => fileInputRef.current?.click()}
              className={clsx(
                "flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-lg cursor-pointer transition-colors",
                errors.cv
                  ? "border-red-300 bg-red-50 hover:border-red-400"
                  : "border-slate-200 bg-slate-50 hover:border-primary/50 hover:bg-primary/5"
              )}
            >
              <Upload
                className={clsx("w-10 h-10 mb-3", errors.cv ? "text-red-400" : "text-slate-400")}
              />
              <p className="text-sm font-medium text-slate-700 mb-1">Click to upload your CV</p>
              <p className="text-xs text-slate-500">PDF, DOC, or DOCX (max 10MB)</p>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleFileChange}
            className="hidden"
          />

          {errors.cv && <p className="mt-1.5 text-sm text-red-500">{errors.cv}</p>}
        </div>

        {/* Form Actions */}
        <div className="flex gap-3 pt-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-3 border border-slate-200 text-slate-600 font-medium rounded-xl hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
        </div>

        {/* Sign Up Prompt */}
        <div className="pt-3 border-t border-slate-100">
          <p className="text-xs text-center text-slate-400">
            Want to track your application?{" "}
            <a
              href={`/portal/register?returnUrl=${encodeURIComponent(`/jobs/${jobId}`)}`}
              className="text-primary font-medium hover:underline"
            >
              Create a free account
            </a>
          </p>
        </div>
      </div>
    );
  }

  // ─── Step 2: Review & Submit (Split View) ──────────────────
  return (
    <div className="flex flex-col" style={{ height: "calc(90vh - 180px)" }}>
      {/* Submit Error */}
      {errors.submit && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600 flex items-center gap-2.5 mb-4 flex-shrink-0">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          {errors.submit}
        </div>
      )}

      {/* Validation errors (name/email) */}
      {(errors.fullName || errors.email) && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600 mb-4 flex-shrink-0">
          {errors.fullName && <p>{errors.fullName}</p>}
          {errors.email && <p>{errors.email}</p>}
        </div>
      )}

      {/* Header bar */}
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={removeFile}
            className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-slate-500" />
          </button>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-600" />
            <span className="text-sm font-medium text-green-800">CV Parsed</span>
          </div>
          {cvFile && (
            <span className="text-xs text-slate-500 truncate max-w-[150px]">
              {cvFile.name}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={removeFile}
          className="text-xs text-primary hover:underline"
        >
          Upload Different File
        </button>
      </div>

      {/* Split View Container */}
      <div
        className={clsx(
          "flex gap-4 flex-1 min-h-0",
          previewUrl ? "flex-col md:flex-row" : "flex-col"
        )}
      >
        {/* Left pane: CV Preview */}
        {previewUrl && (
          <div className="w-full md:w-1/2 flex-shrink-0 border border-slate-200 rounded-lg overflow-hidden bg-slate-50 relative">
            {previewType === "pdf" ? (
              <div className="absolute inset-0 overflow-hidden">
                <iframe
                  src={`${previewUrl}#navpanes=0&scrollbar=1&view=FitH`}
                  title="CV Preview"
                  className="w-full border-0"
                  style={{ height: "calc(100% + 40px)", marginTop: "-40px" }}
                />
              </div>
            ) : (
              <iframe
                src={previewUrl}
                title="CV Preview"
                className="absolute inset-0 w-full h-full border-0"
                sandbox="allow-same-origin"
              />
            )}
          </div>
        )}

        {/* Right pane: Editable fields + Additional Note */}
        <div className={clsx("flex-1 min-w-0 flex flex-col", previewUrl && "overflow-hidden")}>
          <div className="flex-1 overflow-y-auto">
            {parsedData && (
              <CVReviewPane
                parsedData={parsedData}
                onDataChange={(updated) => {
                  setParsedData(updated);
                  // Clear validation errors when user edits
                  if (errors.fullName || errors.email) {
                    setErrors((prev) => ({ ...prev, fullName: undefined, email: undefined }));
                  }
                }}
                onConfirm={handleSubmit}
                onReparse={removeFile}
                isSubmitting={isSubmitting}
                confirmLabel="Submit Application"
              />
            )}
          </div>

          {/* Additional Note - below the review pane */}
          <div className="flex-shrink-0 pt-3 border-t border-slate-200 mt-3">
            <label
              htmlFor="additionalNote"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Additional Note{" "}
              <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <div className="relative">
              <MessageSquare className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <textarea
                id="additionalNote"
                value={additionalNote}
                onChange={(e) => {
                  if (e.target.value.length <= MAX_NOTE_LENGTH) {
                    setAdditionalNote(e.target.value);
                  }
                }}
                rows={2}
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-1 focus:ring-primary outline-none resize-none transition-all"
                placeholder="E.g., availability, visa status, salary expectations..."
              />
            </div>
            <div className="mt-1 flex justify-end text-xs text-slate-500">
              <span className={additionalNote.length >= MAX_NOTE_LENGTH ? "text-red-500" : ""}>
                {additionalNote.length}/{MAX_NOTE_LENGTH}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
