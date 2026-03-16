"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import {
  X,
  Upload,
  FileText,
  Loader2,
  CheckCircle,
  AlertCircle,
  FileQuestion,
} from "lucide-react";
import { clsx } from "clsx";
import mammoth from "mammoth";
import { CVReviewPane } from "@apex-talent/ui";
import type { CVParsedData } from "@apex-talent/ui";

interface ParsedData {
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  summary?: string;
  currentTitle?: string;
  currentCompany?: string;
  experienceYears?: number;
  skills: string[];
  experience: Array<{
    title: string;
    company: string;
    location?: string;
    startDate?: string;
    endDate?: string;
    isCurrent: boolean;
    description?: string;
    achievements: string[];
    skills: string[];
  }>;
  education: Array<{
    institution: string;
    degree?: string;
    field?: string;
    startDate?: string;
    endDate?: string;
    grade?: string;
    achievements: string[];
  }>;
  certifications: Array<{
    name: string;
    issuer?: string;
    issueDate?: string;
    expiryDate?: string;
    credentialId?: string;
    credentialUrl?: string;
  }>;
  fileName?: string;
  fileSize?: number;
  fileType?: string;
  resumeUrl?: string;
  resumeStoragePath?: string;
}

interface AddCandidateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (candidateId: string) => void;
  jobId?: string;
}

type UploadStatus = "idle" | "uploading" | "parsing" | "parsed" | "error";
type ExperienceEntry = ParsedData["experience"][number];
type EducationEntry = ParsedData["education"][number];
type CertificationEntry = ParsedData["certifications"][number];

const parseSkillsInput = (value: string): string[] => {
  const seen = new Set<string>();
  const skills: string[] = [];

  for (const raw of value.split(/[,\n]/)) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    skills.push(trimmed);
  }

  return skills;
};

const sanitizeOptional = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const normalizeName = (name: string): string => {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";

  const tokens = trimmed.split(" ").filter(Boolean);
  const upperTokenCount = tokens.filter((token) => token === token.toUpperCase()).length;
  const shouldNormalize = upperTokenCount >= Math.ceil(tokens.length * 0.6);
  if (!shouldNormalize) return trimmed;

  return tokens
    .map((token) =>
      token
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join("-")
    )
    .join(" ");
};

const sanitizeExperience = (experience: ExperienceEntry[]): ExperienceEntry[] =>
  experience
    .map((exp) => ({
      ...exp,
      title: exp.title.trim(),
      company: exp.company.trim(),
      location: sanitizeOptional(exp.location),
      startDate: sanitizeOptional(exp.startDate),
      endDate: sanitizeOptional(exp.endDate),
      description: sanitizeOptional(exp.description),
      isCurrent: Boolean(exp.isCurrent),
      achievements: (exp.achievements || []).map((item) => item.trim()).filter(Boolean),
      skills: (exp.skills || []).map((item) => item.trim()).filter(Boolean),
    }))
    .filter((exp) => exp.title || exp.company || exp.description || exp.location);

const sanitizeEducation = (education: EducationEntry[]): EducationEntry[] =>
  education
    .map((edu) => ({
      ...edu,
      institution: edu.institution.trim(),
      degree: sanitizeOptional(edu.degree),
      field: sanitizeOptional(edu.field),
      startDate: sanitizeOptional(edu.startDate),
      endDate: sanitizeOptional(edu.endDate),
      grade: sanitizeOptional(edu.grade),
      achievements: (edu.achievements || []).map((item) => item.trim()).filter(Boolean),
    }))
    .filter((edu) => edu.institution || edu.degree || edu.field);

const sanitizeCertifications = (certifications: CertificationEntry[]): CertificationEntry[] =>
  certifications
    .map((cert) => ({
      name: cert.name.trim(),
      issuer: sanitizeOptional(cert.issuer),
      issueDate: sanitizeOptional(cert.issueDate),
      expiryDate: sanitizeOptional(cert.expiryDate),
      credentialId: sanitizeOptional(cert.credentialId),
      credentialUrl: sanitizeOptional(cert.credentialUrl),
    }))
    .filter((cert) => cert.name);

const sanitizeParsedData = (data: ParsedData): ParsedData => ({
  ...data,
  fullName: normalizeName(data.fullName),
  email: data.email.trim(),
  phone: sanitizeOptional(data.phone),
  location: sanitizeOptional(data.location),
  linkedinUrl: sanitizeOptional(data.linkedinUrl),
  portfolioUrl: sanitizeOptional(data.portfolioUrl),
  summary: sanitizeOptional(data.summary),
  currentTitle: sanitizeOptional(data.currentTitle),
  currentCompany: sanitizeOptional(data.currentCompany),
  skills: parseSkillsInput((data.skills || []).join(", ")),
  experience: sanitizeExperience(data.experience || []),
  education: sanitizeEducation(data.education || []),
  certifications: sanitizeCertifications(data.certifications || []),
  experienceYears:
    typeof data.experienceYears === "number" && Number.isFinite(data.experienceYears)
      ? data.experienceYears
      : undefined,
});

export default function AddCandidateModal({
  isOpen,
  onClose,
  onSuccess,
  jobId,
}: AddCandidateModalProps) {
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>("idle");
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [editedData, setEditedData] = useState<ParsedData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<"pdf" | "html" | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Cleanup object URL on unmount or when previewUrl changes
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const resetModal = () => {
    setUploadStatus("idle");
    setParsedData(null);
    setEditedData(null);
    setError(null);
    setSubmitting(false);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setCvFile(null);
    setPreviewUrl(null);
  };

  const handleClose = () => {
    resetModal();
    onClose();
  };

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  }, []);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  const handleFile = async (file: File) => {
    setError(null);
    setUploadStatus("uploading");

    // Store file reference and create preview URL
    setCvFile(file);
    if (previewUrl) URL.revokeObjectURL(previewUrl);

    if (file.type === "application/pdf") {
      setPreviewUrl(URL.createObjectURL(file));
      setPreviewType("pdf");
    } else if (
      file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      file.type === "application/msword"
    ) {
      // Convert DOCX to HTML for preview using mammoth
      setPreviewType(null);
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

    const allowedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain",
    ];

    if (!allowedTypes.includes(file.type)) {
      setError("Please upload a PDF, DOC, DOCX, or TXT file.");
      setUploadStatus("error");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("File size must be less than 10MB.");
      setUploadStatus("error");
      return;
    }

    try {
      setUploadStatus("parsing");

      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/candidates/parse-cv", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to parse CV");
      }

      const nextData = data.data as ParsedData;
      const hydratedData: ParsedData = {
        ...nextData,
        fullName: normalizeName(nextData.fullName || ""),
        skills: nextData.skills || [],
        experience: nextData.experience || [],
        education: nextData.education || [],
        certifications: nextData.certifications || [],
      };
      setParsedData(nextData);
      setEditedData(hydratedData);
      setUploadStatus("parsed");
    } catch (err) {
      console.error("Error parsing CV:", err);
      setError(err instanceof Error ? err.message : "Failed to parse CV. Please try again.");
      setUploadStatus("error");
    }
  };


  const handleSubmit = async () => {
    if (!editedData) return;

    const sanitized = sanitizeParsedData(editedData);

    if (!sanitized.fullName) {
      setError("Candidate full name is required.");
      return;
    }

    if (!sanitized.email) {
      setError("Candidate email is required.");
      return;
    }

    setEditedData(sanitized);
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/candidates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...sanitized,
          resumeFileName: sanitized.fileName,
          resumeUrl: sanitized.resumeUrl,
          resumeStoragePath: sanitized.resumeStoragePath,
          source: "Recruiter",
          jobId,
          parsedData: sanitized,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to create candidate");
      }

      onSuccess(data.data.id);
      handleClose();
    } catch (err) {
      console.error("Error creating candidate:", err);
      setError(err instanceof Error ? err.message : "Failed to create candidate");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={handleClose} />
      <div className={clsx(
        "relative bg-white rounded-xl shadow-xl w-full max-h-[90vh]",
        uploadStatus === "parsed" && previewUrl ? "max-w-7xl overflow-hidden" : "max-w-4xl overflow-y-auto"
      )}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E7EB]">
          <h2 className="text-lg font-semibold text-[#1F2937]">Add New Candidate</h2>
          <button
            onClick={handleClose}
            className="p-2 hover:bg-[#F3F4F6] rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-[#6B7280]" />
          </button>
        </div>

        <div className="p-6">
          {(uploadStatus === "idle" || uploadStatus === "error") && (
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              className={clsx(
                "border-2 border-dashed rounded-xl p-12 text-center transition-all",
                dragActive
                  ? "border-primary bg-primary/5"
                  : "border-[#E5E7EB] hover:border-primary/50 hover:bg-[#F9FAFB]"
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.txt"
                onChange={handleFileInput}
                className="hidden"
              />
              <div className="flex flex-col items-center">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                  <Upload className="w-8 h-8 text-primary" />
                </div>
                <h3 className="text-lg font-semibold text-[#1F2937] mb-2">Upload CV/Resume</h3>
                <p className="text-sm text-[#6B7280] mb-4">Drop your file here or click to browse</p>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-6 py-2.5 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors"
                >
                  Select File
                </button>
                <p className="text-xs text-[#9CA3AF] mt-4">
                  Supported formats: PDF, DOC, DOCX, TXT (max 10MB)
                </p>
              </div>
            </div>
          )}

          {(uploadStatus === "uploading" || uploadStatus === "parsing") && (
            <div className="flex flex-col items-center py-12">
              <Loader2 className="w-12 h-12 text-primary animate-spin mb-4" />
              <p className="text-lg font-medium text-[#1F2937] mb-2">
                {uploadStatus === "uploading" ? "Uploading CV..." : "Processing CV..."}
              </p>
              <p className="text-sm text-[#6B7280]">
                {uploadStatus === "parsing" &&
                  "Extracting candidate information, this may take a moment..."}
              </p>
            </div>
          )}

          {error && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-red-800">Error</p>
                <p className="text-sm text-red-600">{error}</p>
              </div>
            </div>
          )}

          {uploadStatus === "parsed" && editedData && (
            <div className="space-y-4">
              <div className="p-3 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3">
                <CheckCircle className="w-5 h-5 text-green-600" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-green-800">CV Parsed Successfully</p>
                  <p className="text-xs text-green-600">
                    Review and edit extracted information before adding the candidate.
                  </p>
                </div>
                <button onClick={resetModal} className="text-xs text-primary hover:underline flex-shrink-0">
                  Upload Different File
                </button>
              </div>

              <div className={clsx(
                "flex gap-6",
                previewUrl ? "flex-col md:flex-row" : "flex-col"
              )} style={{ height: previewUrl ? "calc(90vh - 220px)" : "auto" }}>
                {/* Left pane: CV Preview */}
                {previewUrl ? (
                  <div className="w-full md:w-1/2 flex-shrink-0 border border-[#E5E7EB] rounded-lg overflow-hidden bg-[#F9FAFB] relative">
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
                ) : cvFile && !previewUrl ? (
                  <div className="flex items-center gap-3 p-4 bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg">
                    <FileQuestion className="w-8 h-8 text-[#9CA3AF]" />
                    <div>
                      <p className="text-sm font-medium text-[#374151]">{cvFile.name}</p>
                      <p className="text-xs text-[#9CA3AF]">
                        Preview not available for this file format.
                      </p>
                    </div>
                  </div>
                ) : null}

                {/* Right pane: Editable fields */}
                <div className={clsx(
                  "flex-1 min-w-0",
                  previewUrl && "overflow-hidden"
                )}>
                  <CVReviewPane
                    parsedData={editedData as CVParsedData}
                    onDataChange={(updated) => setEditedData(updated as unknown as ParsedData)}
                    onConfirm={handleSubmit}
                    onReparse={resetModal}
                    isSubmitting={submitting}
                    confirmLabel="Add Candidate"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {uploadStatus !== "parsed" && (
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-sm font-medium text-[#6B7280] hover:text-[#1F2937] transition-colors"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
