"use client";

import { useState, useRef, FormEvent, ChangeEvent } from "react";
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
  ArrowRight,
  AlertTriangle,
  FileSearch,
} from "lucide-react";
import { clsx } from "clsx";


interface GuestApplicationFormProps {
  jobId: string;
  jobTitle: string;
  companyName: string;
  source?: string;
  onSuccess: (data: { applicationId: string; jobTitle: string; companyName: string }) => void;
  onCancel: () => void;
}

interface FormData {
  fullName: string;
  email: string;
  additionalNote: string;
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

export function GuestApplicationForm({
  jobId,
  jobTitle,
  companyName,
  source,
  onSuccess,
  onCancel,
}: GuestApplicationFormProps) {
  const [formData, setFormData] = useState<FormData>({
    fullName: "",
    email: "",
    additionalNote: "",
  });

  const [cvFile, setCvFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // CV Validation states
  type CVValidationStatus = 'idle' | 'validating' | 'valid' | 'invalid';
  const [cvValidationStatus, setCvValidationStatus] = useState<CVValidationStatus>('idle');
  const [cvValidationError, setCvValidationError] = useState<string | null>(null);
  const [cvAutoPopulated, setCvAutoPopulated] = useState(false);

  const handleInputChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;

    // Limit additional note to max length
    if (name === "additionalNote" && value.length > MAX_NOTE_LENGTH) {
      return;
    }

    setFormData((prev) => ({ ...prev, [name]: value }));
    // Clear error when user types
    if (errors[name as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
    // Dismiss auto-populate banner when user edits name or email
    if (cvAutoPopulated && (name === "fullName" || name === "email")) {
      setCvAutoPopulated(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      setErrors((prev) => ({
        ...prev,
        cv: "File size exceeds 10MB limit",
      }));
      return;
    }

    // Validate file type
    if (!ALLOWED_FILE_TYPES.includes(file.type)) {
      setErrors((prev) => ({
        ...prev,
        cv: "Please upload a PDF, DOC, or DOCX file",
      }));
      return;
    }

    // Set file and start validation
    setCvFile(file);
    setErrors((prev) => ({ ...prev, cv: undefined }));
    setCvValidationStatus('validating');
    setCvValidationError(null);

    try {
      // Fast CV validation
      const validationFormData = new FormData();
      validationFormData.append("cv", file);

      const validationResponse = await fetch("/api/careers/cv/validate", {
        method: "POST",
        body: validationFormData,
      });

      const validationResult = await validationResponse.json();

      if (!validationResponse.ok || !validationResult.success) {
        setCvValidationStatus('invalid');
        setCvValidationError(validationResult.error || "This doesn't appear to be a valid CV/resume");
        return;
      }

      // Validation passed
      setCvValidationStatus('valid');

      // Auto-populate name and email from parsed CV data
      const parsed = validationResult.data?.parsed;
      if (parsed) {
        let didPopulate = false;
        setFormData((prev) => {
          const updated = { ...prev };
          if (!prev.fullName.trim() && parsed.fullName) {
            updated.fullName = parsed.fullName;
            didPopulate = true;
          }
          if (!prev.email.trim() && parsed.email) {
            updated.email = parsed.email;
            didPopulate = true;
          }
          return updated;
        });
        if (didPopulate) {
          setCvAutoPopulated(true);
        }
      }
    } catch (error) {
      console.error("CV validation error:", error);
      // On network error, allow file (validation is optional enhancement)
      setCvValidationStatus('valid');
    }
  };

  const removeFile = () => {
    setCvFile(null);
    setCvValidationStatus('idle');
    setCvValidationError(null);
    setCvAutoPopulated(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    // Full name validation
    if (!formData.fullName.trim()) {
      newErrors.fullName = "Full name is required";
    } else if (formData.fullName.trim().length < 2) {
      newErrors.fullName = "Name must be at least 2 characters";
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email.trim()) {
      newErrors.email = "Email address is required";
    } else if (!emailRegex.test(formData.email)) {
      newErrors.email = "Please enter a valid email address";
    }

    // CV validation
    if (!cvFile) {
      newErrors.cv = "Please upload your CV/Resume";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!validateForm()) return;

    setIsSubmitting(true);
    setErrors({});

    try {
      const formDataToSend = new FormData();
      formDataToSend.append("jobId", jobId);
      formDataToSend.append("fullName", formData.fullName.trim());
      formDataToSend.append("email", formData.email.trim().toLowerCase());

      if (formData.additionalNote.trim()) {
        formDataToSend.append("additionalNote", formData.additionalNote.trim());
      }
      if (source) {
        formDataToSend.append("source", source);
      }
      if (cvFile) {
        formDataToSend.append("cv", cvFile);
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

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Sign Up Prompt - At the TOP */}
      <div className="p-4 bg-primary/5 border border-primary/20 rounded-lg">
        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-700">
            Want to track your application status?
          </p>
          <a
            href={`/portal/register?returnUrl=${encodeURIComponent(`/jobs/${jobId}`)}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            Create a free account
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </div>

      {/* Submit Error */}
      {errors.submit && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600 flex items-center gap-2">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          {errors.submit}
        </div>
      )}

      {/* Auto-populated info banner */}
      {cvAutoPopulated && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-blue-700">
            We extracted your name and email from your CV. Please verify the details below.
          </p>
        </div>
      )}

      {/* Basic Info Section */}
      <div className="space-y-4">
        {/* Full Name */}
        <div>
          <label
            htmlFor="fullName"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Full Name <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              id="fullName"
              name="fullName"
              value={formData.fullName}
              onChange={handleInputChange}
              className={clsx(
                "w-full pl-11 pr-4 py-3 rounded-lg border text-sm focus:ring-1 focus:ring-primary outline-none transition-all",
                errors.fullName
                  ? "border-red-300 focus:border-red-500"
                  : "border-slate-200 focus:border-primary"
              )}
              placeholder="Enter your full name"
            />
          </div>
          {errors.fullName && (
            <p className="mt-1.5 text-sm text-red-500">{errors.fullName}</p>
          )}
        </div>

        {/* Email */}
        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Email Address <span className="text-red-500">*</span>
          </label>
          <p className="text-xs text-slate-500 mb-1.5">
            We&apos;ll send application updates to this email
          </p>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              className={clsx(
                "w-full pl-11 pr-4 py-3 rounded-lg border text-sm focus:ring-1 focus:ring-primary outline-none transition-all",
                errors.email
                  ? "border-red-300 focus:border-red-500"
                  : "border-slate-200 focus:border-primary"
              )}
              placeholder="you@example.com"
            />
          </div>
          {errors.email && (
            <p className="mt-1.5 text-sm text-red-500">{errors.email}</p>
          )}
        </div>
      </div>

      {/* CV Upload */}
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1.5">
          CV / Resume <span className="text-red-500">*</span>
        </label>

        {cvFile ? (
          <div className={clsx(
            "p-4 border rounded-lg overflow-hidden",
            cvValidationStatus === 'validating' && "bg-primary/5 border-primary/30",
            cvValidationStatus === 'valid' && "bg-green-50 border-green-200",
            cvValidationStatus === 'invalid' && "bg-red-50 border-red-200"
          )}>
            {/* Validation in progress */}
            {cvValidationStatus === 'validating' && (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <FileSearch className="w-6 h-6 text-primary animate-pulse" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate max-w-[200px]">
                      {cvFile.name}
                    </p>
                    <p className="text-xs text-primary">Validating document...</p>
                  </div>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-primary h-1.5 rounded-full animate-pulse w-2/3" />
                </div>
              </div>
            )}

            {/* Validation passed */}
            {cvValidationStatus === 'valid' && (
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-green-600 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-green-900 truncate max-w-[200px]">
                    {cvFile.name}
                  </p>
                  <p className="text-xs text-green-600">
                    {(cvFile.size / 1024).toFixed(1)} KB • Valid CV detected
                  </p>
                </div>
                <button
                  type="button"
                  onClick={removeFile}
                  className="p-1.5 text-green-600 hover:bg-green-100 rounded-lg transition-colors flex-shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            )}

            {/* Validation failed */}
            {cvValidationStatus === 'invalid' && (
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
              className={clsx(
                "w-10 h-10 mb-3",
                errors.cv ? "text-red-400" : "text-slate-400"
              )}
            />
            <p className="text-sm font-medium text-slate-700 mb-1">
              Click to upload your CV
            </p>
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

      {/* Additional Note */}
      <div>
        <label
          htmlFor="additionalNote"
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          Additional Note{" "}
          <span className="text-slate-400 font-normal">(Optional)</span>
        </label>
        <p className="text-xs text-slate-500 mb-1.5">
          Share any relevant information not in your CV
        </p>
        <div className="relative">
          <MessageSquare className="absolute left-3.5 top-3 w-5 h-5 text-slate-400" />
          <textarea
            id="additionalNote"
            name="additionalNote"
            value={formData.additionalNote}
            onChange={handleInputChange}
            rows={4}
            className={clsx(
              "w-full pl-11 pr-4 py-3 rounded-lg border text-sm focus:ring-1 focus:ring-primary outline-none resize-none transition-all",
              errors.additionalNote
                ? "border-red-300 focus:border-red-500"
                : "border-slate-200 focus:border-primary"
            )}
            placeholder="E.g., availability, visa status, salary expectations, or anything else you'd like us to know..."
          />
        </div>
        <div className="mt-1.5 flex justify-between text-xs text-slate-500">
          <span>{errors.additionalNote || ""}</span>
          <span className={formData.additionalNote.length >= MAX_NOTE_LENGTH ? "text-red-500" : ""}>
            {formData.additionalNote.length}/{MAX_NOTE_LENGTH}
          </span>
        </div>
      </div>

      {/* Form Actions */}
      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="flex-1 py-3 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting || cvValidationStatus === 'validating' || cvValidationStatus === 'invalid'}
          className="flex-1 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Submitting...
            </>
          ) : (
            <>
              <CheckCircle2 className="w-5 h-5" />
              Submit Application
            </>
          )}
        </button>
      </div>
    </form>
  );
}
