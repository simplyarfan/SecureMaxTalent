"use client";

import { useState, useCallback, useRef } from "react";
import { X, Upload, FileText, Loader2, CheckCircle, AlertCircle, User, Linkedin, Globe, Calendar, GraduationCap, Briefcase, MapPin, Github } from "lucide-react";
import { clsx } from "clsx";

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
  jobId?: string; // Optional job to automatically apply to
}

type UploadStatus = "idle" | "uploading" | "parsing" | "parsed" | "error";

// Helper to ensure URLs have proper protocol for external links
const ensureAbsoluteUrl = (url: string | undefined): string => {
  if (!url) return "";
  const trimmed = url.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return `https://${trimmed}`;
};

// Helper to detect if a URL is a GitHub link
const isGitHubUrl = (url: string | undefined): boolean => {
  if (!url) return false;
  return url.toLowerCase().includes("github.com");
};

export default function AddCandidateModal({ isOpen, onClose, onSuccess, jobId }: AddCandidateModalProps) {
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>("idle");
  const [parsedData, setParsedData] = useState<ParsedData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetModal = () => {
    setUploadStatus("idle");
    setParsedData(null);
    setError(null);
    setSubmitting(false);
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

    // Validate file type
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

    // Validate file size (10MB max)
    if (file.size > 10 * 1024 * 1024) {
      setError("File size must be less than 10MB.");
      setUploadStatus("error");
      return;
    }

    try {
      setUploadStatus("parsing");

      // Upload and parse the CV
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

      setParsedData(data.data);
      setUploadStatus("parsed");
    } catch (err) {
      console.error("Error parsing CV:", err);
      setError(err instanceof Error ? err.message : "Failed to parse CV. Please try again.");
      setUploadStatus("error");
    }
  };

  const handleSubmit = async () => {
    if (!parsedData) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/candidates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...parsedData,
          resumeFileName: parsedData.fileName,
          resumeUrl: parsedData.resumeUrl,
          resumeStoragePath: parsedData.resumeStoragePath,
          source: "Recruiter",
          jobId,
          parsedData, // Store full parse result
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
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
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
          {/* Upload Area */}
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
                <h3 className="text-lg font-semibold text-[#1F2937] mb-2">
                  Upload CV/Resume
                </h3>
                <p className="text-sm text-[#6B7280] mb-4">
                  Drop your file here or click to browse
                </p>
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

          {/* Uploading/Parsing State */}
          {(uploadStatus === "uploading" || uploadStatus === "parsing") && (
            <div className="flex flex-col items-center py-12">
              <Loader2 className="w-12 h-12 text-primary animate-spin mb-4" />
              <p className="text-lg font-medium text-[#1F2937] mb-2">
                {uploadStatus === "uploading" ? "Uploading CV..." : "Parsing CV with AI..."}
              </p>
              <p className="text-sm text-[#6B7280]">
                {uploadStatus === "parsing" && "Extracting candidate information, this may take a moment..."}
              </p>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-red-800">Error</p>
                <p className="text-sm text-red-600">{error}</p>
              </div>
            </div>
          )}

          {/* Parsed Data Preview */}
          {uploadStatus === "parsed" && parsedData && (
            <div className="space-y-6">
              {/* Success Banner */}
              <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3">
                <CheckCircle className="w-5 h-5 text-green-600" />
                <div>
                  <p className="text-sm font-medium text-green-800">CV Parsed Successfully</p>
                  <p className="text-sm text-green-600">
                    Review the extracted information below and click &quot;Add Candidate&quot; to proceed.
                  </p>
                </div>
              </div>

              {/* File Info */}
              <div className="flex items-center gap-3 p-3 bg-[#F9FAFB] rounded-lg">
                <FileText className="w-5 h-5 text-[#6B7280]" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#1F2937] truncate">
                    {parsedData.fileName}
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    {parsedData.fileSize && `${(parsedData.fileSize / 1024).toFixed(1)} KB`}
                  </p>
                </div>
                <button
                  onClick={resetModal}
                  className="text-xs text-primary hover:underline"
                >
                  Upload Different File
                </button>
              </div>

              {/* Candidate Preview */}
              <div className="border border-[#E5E7EB] rounded-lg overflow-hidden">
                {/* Header */}
                <div className="bg-[#F9FAFB] px-4 py-3 border-b border-[#E5E7EB]">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center text-white font-semibold">
                      {parsedData.fullName
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .toUpperCase()
                        .slice(0, 2)}
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold text-[#1F2937]">
                        {parsedData.fullName}
                      </h3>
                      <p className="text-sm text-[#6B7280]">
                        {parsedData.currentTitle}
                        {parsedData.currentCompany && ` at ${parsedData.currentCompany}`}
                      </p>
                    </div>
                    {/* Social Links */}
                    <div className="flex items-center gap-2">
                      {parsedData.linkedinUrl && (
                        <a
                          href={ensureAbsoluteUrl(parsedData.linkedinUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 hover:bg-[#E5E7EB] rounded-lg transition-colors"
                          title="LinkedIn Profile"
                        >
                          <Linkedin className="w-4 h-4 text-[#0A66C2]" />
                        </a>
                      )}
                      {parsedData.portfolioUrl && (
                        <a
                          href={ensureAbsoluteUrl(parsedData.portfolioUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 hover:bg-[#E5E7EB] rounded-lg transition-colors"
                          title={isGitHubUrl(parsedData.portfolioUrl) ? "GitHub Profile" : "Portfolio/Website"}
                        >
                          {isGitHubUrl(parsedData.portfolioUrl) ? (
                            <Github className="w-4 h-4 text-[#24292f]" />
                          ) : (
                            <Globe className="w-4 h-4 text-[#6B7280]" />
                          )}
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* Details Grid */}
                <div className="p-4 grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-medium text-[#6B7280] uppercase">Email</label>
                    <p className="text-sm text-[#1F2937]">{parsedData.email || "-"}</p>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B7280] uppercase">Phone</label>
                    <p className="text-sm text-[#1F2937]">{parsedData.phone || "-"}</p>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B7280] uppercase">Location</label>
                    <p className="text-sm text-[#1F2937] flex items-center gap-1">
                      {parsedData.location ? (
                        <>
                          <MapPin className="w-3 h-3 text-[#9CA3AF]" />
                          {parsedData.location}
                        </>
                      ) : "-"}
                    </p>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#6B7280] uppercase">Experience</label>
                    <p className="text-sm text-[#1F2937]">
                      {parsedData.experienceYears ? `${parsedData.experienceYears} years` : "-"}
                    </p>
                  </div>
                </div>

                {/* LinkedIn & Portfolio URLs (if detected) */}
                {(parsedData.linkedinUrl || parsedData.portfolioUrl) && (
                  <div className="px-4 pb-4">
                    <label className="text-xs font-medium text-[#6B7280] uppercase mb-2 block">Links</label>
                    <div className="flex flex-wrap gap-2">
                      {parsedData.linkedinUrl && (
                        <a
                          href={ensureAbsoluteUrl(parsedData.linkedinUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#E5E7EB] hover:bg-[#D1D5DB] text-[#374151] text-xs rounded-md transition-colors"
                        >
                          <Linkedin className="w-3 h-3 text-[#0A66C2]" />
                          LinkedIn
                        </a>
                      )}
                      {parsedData.portfolioUrl && (
                        <a
                          href={ensureAbsoluteUrl(parsedData.portfolioUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#E5E7EB] hover:bg-[#D1D5DB] text-[#374151] text-xs rounded-md transition-colors"
                        >
                          {isGitHubUrl(parsedData.portfolioUrl) ? (
                            <>
                              <Github className="w-3 h-3 text-[#24292f]" />
                              GitHub
                            </>
                          ) : (
                            <>
                              <Globe className="w-3 h-3" />
                              Portfolio
                            </>
                          )}
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* Summary */}
                {parsedData.summary && (
                  <div className="px-4 pb-4">
                    <label className="text-xs font-medium text-[#6B7280] uppercase">Summary</label>
                    <p className="text-sm text-[#1F2937] mt-1 line-clamp-3">
                      {parsedData.summary}
                    </p>
                  </div>
                )}

                {/* Skills */}
                {parsedData.skills && parsedData.skills.length > 0 && (
                  <div className="px-4 pb-4">
                    <label className="text-xs font-medium text-[#6B7280] uppercase">
                      Skills ({parsedData.skills.length})
                    </label>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {parsedData.skills.map((skill, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-1 bg-[#E5E7EB] text-[#374151] text-xs rounded-full"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Experience Preview - Enhanced */}
                {parsedData.experience && parsedData.experience.length > 0 && (
                  <div className="px-4 pb-4 border-t border-[#E5E7EB] pt-4">
                    <label className="text-xs font-medium text-[#6B7280] uppercase mb-3 flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5" />
                      Work Experience ({parsedData.experience.length})
                    </label>
                    <div className="space-y-3">
                      {parsedData.experience.map((exp, idx) => (
                        <div key={idx} className="flex gap-3 p-2 rounded-lg bg-[#F9FAFB]">
                          <div className="w-8 h-8 rounded bg-white border border-[#E5E7EB] flex items-center justify-center flex-shrink-0">
                            <Briefcase className="w-4 h-4 text-[#6B7280]" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-[#1F2937]">
                              {exp.title}
                            </p>
                            <p className="text-xs text-[#6B7280]">{exp.company}</p>
                            <div className="flex items-center gap-2 mt-1 text-xs text-[#9CA3AF]">
                              {(exp.startDate || exp.endDate) && (
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  {exp.startDate || "?"} - {exp.isCurrent ? "Present" : (exp.endDate || "?")}
                                </span>
                              )}
                              {exp.location && (
                                <span className="flex items-center gap-1">
                                  <MapPin className="w-3 h-3" />
                                  {exp.location}
                                </span>
                              )}
                            </div>
                            {exp.description && (
                              <p className="text-xs text-[#6B7280] mt-1 line-clamp-2">
                                {exp.description}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Education Preview - Enhanced */}
                {parsedData.education && parsedData.education.length > 0 && (
                  <div className="px-4 pb-4 border-t border-[#E5E7EB] pt-4">
                    <label className="text-xs font-medium text-[#6B7280] uppercase mb-3 flex items-center gap-1.5">
                      <GraduationCap className="w-3.5 h-3.5" />
                      Education ({parsedData.education.length})
                    </label>
                    <div className="space-y-3">
                      {parsedData.education.map((edu, idx) => (
                        <div key={idx} className="flex gap-3 p-2 rounded-lg bg-[#F9FAFB]">
                          <div className="w-8 h-8 rounded bg-white border border-[#E5E7EB] flex items-center justify-center flex-shrink-0">
                            <GraduationCap className="w-4 h-4 text-[#6B7280]" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-[#1F2937]">
                              {edu.degree ? `${edu.degree}${edu.field ? ` in ${edu.field}` : ""}` : edu.field || "Degree not specified"}
                            </p>
                            <p className="text-xs text-[#6B7280]">{edu.institution}</p>
                            <div className="flex items-center gap-2 mt-1 text-xs text-[#9CA3AF]">
                              {(edu.startDate || edu.endDate) && (
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  {edu.startDate || "?"} - {edu.endDate || "Present"}
                                </span>
                              )}
                              {edu.grade && (
                                <span className="px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-xs">
                                  {edu.grade}
                                </span>
                              )}
                            </div>
                            {edu.achievements && edu.achievements.length > 0 && (
                              <p className="text-xs text-[#6B7280] mt-1">
                                {edu.achievements.join(", ")}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#E5E7EB]">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-[#6B7280] hover:text-[#1F2937] transition-colors"
          >
            Cancel
          </button>
          {uploadStatus === "parsed" && parsedData && (
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Adding...
                </>
              ) : (
                "Add Candidate"
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
