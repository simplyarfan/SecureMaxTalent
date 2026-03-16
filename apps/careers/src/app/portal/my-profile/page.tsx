"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  Building2,
  GraduationCap,
  Linkedin,
  Globe,
  FileText,
  Upload,
  Loader2,
  Save,
  AlertCircle,
  CheckCircle2,
  Plus,
  Trash2,
  Edit2,
  X,
  AlertTriangle,
  FileSearch,
  Award,
  ExternalLink,
} from "lucide-react";
import { clsx } from "clsx";
import mammoth from "mammoth";
import { CVReviewPane } from "@apex-talent/ui";
import type { CVParsedData } from "@apex-talent/ui";
import { PortalLayout } from "@/components/PortalLayout";

interface ParsedCVDataType {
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
  experience: {
    title: string;
    company: string;
    location?: string;
    startDate?: string;
    endDate?: string;
    isCurrent: boolean;
    description?: string;
    achievements: string[];
    skills: string[];
  }[];
  education: {
    institution: string;
    degree?: string;
    field?: string;
    startDate?: string;
    endDate?: string;
    grade?: string;
    achievements: string[];
  }[];
  certifications: {
    name: string;
    issuer?: string;
    issueDate?: string;
    expiryDate?: string;
    credentialId?: string;
    credentialUrl?: string;
  }[];
}

interface Education {
  id: string;
  institution: string;
  degree?: string;
  field?: string;
  startDate?: string;
  endDate?: string;
  grade?: string;
  achievements: string[];
}

interface Experience {
  id: string;
  title: string;
  company: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  isCurrent: boolean;
  description?: string;
  achievements: string[];
  skills: string[];
}

interface Certification {
  id: string;
  name: string;
  issuer?: string;
  issueDate?: string;
  expiryDate?: string;
  credentialId?: string;
  credentialUrl?: string;
}

interface ProfileData {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  avatarUrl?: string;
  isEmailVerified: boolean;
  location?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  skills: string[];
  experienceYears?: number;
  currentTitle?: string;
  currentCompany?: string;
  summary?: string;
  resumeUrl?: string;
  resumeFileName?: string;
  education: Education[];
  experience: Experience[];
  certifications: Certification[];
}

// Helper to safely parse JSON response from mutations
async function safeJsonParse(response: Response): Promise<{ success: boolean; data?: unknown; error?: string; warnings?: string[] }> {
  const contentType = response.headers.get("content-type");
  if (!contentType?.includes("application/json")) {
    return { success: false, error: `Server error: ${response.status} ${response.statusText}` };
  }
  try {
    return await response.json();
  } catch {
    return { success: false, error: "Failed to parse server response" };
  }
}

interface MyProfileClientProps {
  initialData?: { success: boolean; data: ProfileData } | null;
}

export default function MyProfileClient() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data, isLoading, error, mutate } = useSWR<{ success: boolean; data: ProfileData }>(
    "/api/portal/my-profile",
    { revalidateOnFocus: false, dedupingInterval: 30000 }
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingCV, setIsUploadingCV] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: "success" | "error" | "warning"; text: string } | null>(null);
  const [skillInput, setSkillInput] = useState("");

  // CV Validation states
  type CVValidationStatus = 'idle' | 'validating' | 'valid' | 'invalid';
  const [cvValidationStatus, setCvValidationStatus] = useState<CVValidationStatus>('idle');
  const [cvValidationError, setCvValidationError] = useState<string | null>(null);
  const [cvFileName, setCvFileName] = useState<string | null>(null);

  // CV Review states - for showing parsed data before saving
  const [showCVReviewModal, setShowCVReviewModal] = useState(false);
  const [parsedCVData, setParsedCVData] = useState<ParsedCVDataType | null>(null);
  const [pendingCVFile, setPendingCVFile] = useState<File | null>(null);

  const [formData, setFormData] = useState({
    fullName: "",
    phone: "",
    location: "",
    linkedinUrl: "",
    portfolioUrl: "",
    skills: [] as string[],
    experienceYears: "",
    currentTitle: "",
    currentCompany: "",
    summary: "",
  });

  const [editingEducation, setEditingEducation] = useState<Education | null>(null);
  const [editingExperience, setEditingExperience] = useState<Experience | null>(null);
  const [editingCertification, setEditingCertification] = useState<Certification | null>(null);
  const [showEducationForm, setShowEducationForm] = useState(false);
  const [showExperienceForm, setShowExperienceForm] = useState(false);
  const [showCertificationForm, setShowCertificationForm] = useState(false);

  useEffect(() => {
    if (data?.data) {
      setFormData({
        fullName: data.data.fullName || "",
        phone: data.data.phone || "",
        location: data.data.location || "",
        linkedinUrl: data.data.linkedinUrl || "",
        portfolioUrl: data.data.portfolioUrl || "",
        skills: data.data.skills || [],
        experienceYears: data.data.experienceYears?.toString() || "",
        currentTitle: data.data.currentTitle || "",
        currentCompany: data.data.currentCompany || "",
        summary: data.data.summary || "",
      });
    }
  }, [data]);

  useEffect(() => {
    if (error) {
      router.push("/portal/login");
    }
  }, [error, router]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setSaveMessage(null);
  };

  const handleAddSkill = () => {
    if (skillInput.trim() && !formData.skills.includes(skillInput.trim())) {
      setFormData((prev) => ({
        ...prev,
        skills: [...prev.skills, skillInput.trim()],
      }));
      setSkillInput("");
    }
  };

  const handleRemoveSkill = (skill: string) => {
    setFormData((prev) => ({
      ...prev,
      skills: prev.skills.filter((s) => s !== skill),
    }));
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);
    setSaveMessage(null);

    try {
      const response = await fetch("/api/portal/my-profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const result = await safeJsonParse(response);

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Failed to save profile");
      }

      setSaveMessage({ type: "success", text: "Profile saved successfully" });
      mutate();
    } catch (err) {
      setSaveMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save profile",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCVUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type and size
    const allowedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!allowedTypes.includes(file.type)) {
      setSaveMessage({ type: "error", text: "Please upload a PDF, DOC, or DOCX file." });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setSaveMessage({ type: "error", text: "File size must be less than 10MB." });
      return;
    }

    // Set file name and start validation
    setCvFileName(file.name);
    setCvValidationStatus('validating');
    setCvValidationError(null);
    setSaveMessage(null);

    try {
      // Step 1: Parse CV with parseOnly=true (validates and extracts data without saving)
      const formDataUpload = new FormData();
      formDataUpload.append("file", file);
      formDataUpload.append("parseOnly", "true");

      const response = await fetch("/api/portal/my-profile/cv", {
        method: "POST",
        body: formDataUpload,
      });

      const result = await safeJsonParse(response) as { success: boolean; data?: { parsed: ParsedCVDataType }; error?: string };

      if (!response.ok || !result.success) {
        setCvValidationStatus('invalid');
        setCvValidationError(result.error || "This doesn't appear to be a valid CV/resume.");
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
        return;
      }

      // Validation passed - show review modal with parsed data
      setCvValidationStatus('valid');
      setParsedCVData(result.data?.parsed || null);
      setPendingCVFile(file);
      setShowCVReviewModal(true);
    } catch (err) {
      setCvValidationStatus('idle');
      setCvFileName(null);
      setSaveMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to parse CV",
      });
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  // Handle saving the CV after user reviews the parsed data
  const handleConfirmCVSave = async (editedData: ParsedCVDataType) => {
    if (!pendingCVFile) return;

    setIsUploadingCV(true);
    setSaveMessage(null);

    try {
      const formDataUpload = new FormData();
      formDataUpload.append("file", pendingCVFile);
      formDataUpload.append("parsedData", JSON.stringify(editedData));

      const response = await fetch("/api/portal/my-profile/cv", {
        method: "POST",
        body: formDataUpload,
      });

      const result = await safeJsonParse(response) as { success: boolean; warnings?: string[]; error?: string };

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Failed to upload CV");
      }

      // Check if there were any warnings (partial failures)
      if (result.warnings && result.warnings.length > 0) {
        setSaveMessage({
          type: "warning",
          text: `CV uploaded successfully! ${result.warnings.join(" ")}`,
        });
      } else {
        setSaveMessage({ type: "success", text: "CV uploaded and profile updated!" });
      }

      // Reset states
      setShowCVReviewModal(false);
      setParsedCVData(null);
      setPendingCVFile(null);
      setCvValidationStatus('idle');
      setCvFileName(null);
      mutate();
    } catch (err) {
      setSaveMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to upload CV",
      });
    } finally {
      setIsUploadingCV(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  // Cancel CV review
  const handleCancelCVReview = () => {
    setShowCVReviewModal(false);
    setParsedCVData(null);
    setPendingCVFile(null);
    setCvValidationStatus('idle');
    setCvFileName(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Helper to reset CV selection
  const handleRemoveCV = () => {
    setCvFileName(null);
    setCvValidationStatus('idle');
    setCvValidationError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSaveEducation = async (education: Partial<Education>) => {
    try {
      const currentEducation = data?.data.education || [];
      let updatedEducation;

      if (editingEducation) {
        updatedEducation = currentEducation.map((e) =>
          e.id === editingEducation.id ? { ...e, ...education } : e
        );
      } else {
        updatedEducation = [...currentEducation, { ...education, id: Date.now().toString() }];
      }

      const response = await fetch("/api/portal/my-profile/education", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ education: updatedEducation }),
      });

      if (!response.ok) {
        throw new Error("Failed to save education");
      }

      mutate();
      setShowEducationForm(false);
      setEditingEducation(null);
    } catch (err) {
      setSaveMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save education",
      });
    }
  };

  const handleDeleteEducation = async (id: string) => {
    try {
      const response = await fetch(`/api/portal/my-profile/education?id=${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete education");
      }

      mutate();
    } catch (err) {
      setSaveMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete education",
      });
    }
  };

  const handleSaveExperience = async (experience: Partial<Experience>) => {
    try {
      const currentExperience = data?.data.experience || [];
      let updatedExperience;

      if (editingExperience) {
        updatedExperience = currentExperience.map((e) =>
          e.id === editingExperience.id ? { ...e, ...experience } : e
        );
      } else {
        updatedExperience = [...currentExperience, { ...experience, id: Date.now().toString() }];
      }

      const response = await fetch("/api/portal/my-profile/experience", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ experience: updatedExperience }),
      });

      if (!response.ok) {
        throw new Error("Failed to save experience");
      }

      mutate();
      setShowExperienceForm(false);
      setEditingExperience(null);
    } catch (err) {
      setSaveMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save experience",
      });
    }
  };

  const handleDeleteExperience = async (id: string) => {
    try {
      const response = await fetch(`/api/portal/my-profile/experience?id=${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete experience");
      }

      mutate();
    } catch (err) {
      setSaveMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete experience",
      });
    }
  };

  const handleSaveCertification = async (certification: Partial<Certification>) => {
    try {
      const currentCertifications = data?.data.certifications || [];
      let updatedCertifications;

      if (editingCertification) {
        updatedCertifications = currentCertifications.map((c) =>
          c.id === editingCertification.id ? { ...c, ...certification } : c
        );
      } else {
        updatedCertifications = [...currentCertifications, { ...certification, id: Date.now().toString() }];
      }

      const response = await fetch("/api/portal/my-profile/certifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ certifications: updatedCertifications }),
      });

      if (!response.ok) {
        throw new Error("Failed to save certification");
      }

      mutate();
      setShowCertificationForm(false);
      setEditingCertification(null);
    } catch (err) {
      setSaveMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save certification",
      });
    }
  };

  const handleDeleteCertification = async (id: string) => {
    try {
      const response = await fetch(`/api/portal/my-profile/certifications?id=${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete certification");
      }

      mutate();
    } catch (err) {
      setSaveMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete certification",
      });
    }
  };

  if (isLoading) {
    return (
      <PortalLayout>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Header Skeleton */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-lg bg-slate-200 animate-pulse" />
              <div>
                <div className="h-7 w-32 bg-slate-200 rounded animate-pulse" />
                <div className="h-4 w-56 bg-slate-200 rounded mt-2 animate-pulse" />
              </div>
            </div>
          </div>

          {/* Basic Info Card Skeleton */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 mb-6">
            <div className="h-5 w-32 bg-slate-200 rounded mb-6 animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[1, 2, 3, 4].map((i) => (
                <div key={i}>
                  <div className="h-4 w-24 bg-slate-200 rounded mb-2 animate-pulse" />
                  <div className="h-11 w-full bg-slate-200 rounded-lg animate-pulse" />
                </div>
              ))}
            </div>
          </div>

          {/* Professional Info Skeleton */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 mb-6">
            <div className="h-5 w-40 bg-slate-200 rounded mb-6 animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[1, 2, 3, 4].map((i) => (
                <div key={i}>
                  <div className="h-4 w-28 bg-slate-200 rounded mb-2 animate-pulse" />
                  <div className="h-11 w-full bg-slate-200 rounded-lg animate-pulse" />
                </div>
              ))}
            </div>
            <div className="mt-6">
              <div className="h-4 w-20 bg-slate-200 rounded mb-2 animate-pulse" />
              <div className="h-24 w-full bg-slate-200 rounded-lg animate-pulse" />
            </div>
          </div>

          {/* Skills Skeleton */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 mb-6">
            <div className="h-5 w-16 bg-slate-200 rounded mb-6 animate-pulse" />
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-8 w-20 bg-slate-200 rounded-full animate-pulse" />
              ))}
            </div>
          </div>

          {/* Experience Skeleton */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 mb-6">
            <div className="flex items-center justify-between mb-6">
              <div className="h-5 w-24 bg-slate-200 rounded animate-pulse" />
              <div className="h-9 w-28 bg-slate-200 rounded-lg animate-pulse" />
            </div>
            {[1, 2].map((i) => (
              <div key={i} className="border-b border-slate-100 pb-4 mb-4 last:border-0 last:pb-0 last:mb-0">
                <div className="h-5 w-48 bg-slate-200 rounded mb-2 animate-pulse" />
                <div className="h-4 w-36 bg-slate-200 rounded mb-2 animate-pulse" />
                <div className="h-3 w-24 bg-slate-200 rounded animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      </PortalLayout>
    );
  }

  const profile = data?.data;

  return (
    <PortalLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <User className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">My Profile</h1>
              <p className="text-slate-600">Manage your candidate profile and CV</p>
            </div>
          </div>
        </div>

        {/* Save Message */}
        {saveMessage && (
          <div
            className={clsx(
              "mb-6 p-4 rounded-xl flex items-start gap-3 text-sm",
              saveMessage.type === "success" && "bg-green-50 border border-green-200 text-green-700",
              saveMessage.type === "warning" && "bg-amber-50 border border-amber-200 text-amber-700",
              saveMessage.type === "error" && "bg-red-50 border border-red-200 text-red-700"
            )}
          >
            {saveMessage.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 flex-shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            )}
            <span>{saveMessage.text}</span>
          </div>
        )}

        <div className="space-y-6">
          {/* CV Upload Section */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-slate-600" />
                <h2 className="text-lg font-semibold text-slate-900">CV / Resume</h2>
              </div>
            </div>
            <div className="p-6">
              {/* Show validation/upload progress if file is being processed */}
              {cvFileName && (cvValidationStatus === 'validating' || cvValidationStatus === 'valid' || cvValidationStatus === 'invalid') ? (
                <div className={clsx(
                  "rounded-lg border overflow-hidden",
                  cvValidationStatus === 'invalid' ? "border-red-300 bg-red-50" :
                  cvValidationStatus === 'valid' && isUploadingCV ? "border-blue-300 bg-blue-50" :
                  cvValidationStatus === 'valid' ? "border-green-300 bg-green-50" :
                  "border-slate-200 bg-white"
                )}>
                  {/* File info row */}
                  <div className="flex items-center gap-3 p-4">
                    {cvValidationStatus === 'validating' ? (
                      <FileSearch className="w-6 h-6 text-primary flex-shrink-0 animate-pulse" />
                    ) : cvValidationStatus === 'valid' && isUploadingCV ? (
                      <Loader2 className="w-6 h-6 text-blue-600 flex-shrink-0 animate-spin" />
                    ) : cvValidationStatus === 'valid' ? (
                      <CheckCircle2 className="w-6 h-6 text-green-600 flex-shrink-0" />
                    ) : (
                      <AlertTriangle className="w-6 h-6 text-red-500 flex-shrink-0" />
                    )}
                    <div className="flex-1 min-w-0 overflow-hidden">
                      <p className="text-sm font-medium text-slate-900 truncate max-w-[280px]" title={cvFileName}>
                        {cvFileName}
                      </p>
                      <p className={clsx(
                        "text-xs",
                        cvValidationStatus === 'validating' ? "text-primary" :
                        cvValidationStatus === 'valid' && isUploadingCV ? "text-blue-600" :
                        cvValidationStatus === 'valid' ? "text-green-600" :
                        "text-red-600"
                      )}>
                        {cvValidationStatus === 'validating' && "Checking document..."}
                        {cvValidationStatus === 'valid' && isUploadingCV && "Parsing CV and updating profile..."}
                        {cvValidationStatus === 'valid' && !isUploadingCV && "Valid CV detected"}
                        {cvValidationStatus === 'invalid' && "Invalid document"}
                      </p>
                    </div>
                    {cvValidationStatus !== 'validating' && !isUploadingCV && (
                      <button
                        onClick={handleRemoveCV}
                        className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Progress bar */}
                  {(cvValidationStatus === 'validating' || isUploadingCV) && (
                    <div className="h-1 bg-slate-200">
                      <div
                        className={clsx(
                          "h-full transition-all duration-500",
                          cvValidationStatus === 'validating' ? "bg-primary animate-pulse" : "bg-blue-500"
                        )}
                        style={{ width: cvValidationStatus === 'validating' ? '40%' : '70%' }}
                      />
                    </div>
                  )}

                  {/* Invalid CV error section */}
                  {cvValidationStatus === 'invalid' && cvValidationError && (
                    <div className="p-4 border-t border-red-200 bg-red-50">
                      <p className="text-sm text-red-700 mb-3">{cvValidationError}</p>
                      <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-white border border-red-300 text-red-700 text-sm font-medium rounded-lg hover:bg-red-50 transition-colors">
                        <Upload className="w-4 h-4" />
                        Choose Different File
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".pdf,.doc,.docx"
                          onChange={handleCVUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}
                </div>
              ) : profile?.resumeFileName ? (
                <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <FileText className="w-8 h-8 text-primary" />
                    <div className="overflow-hidden">
                      <p className="font-medium text-slate-900 truncate max-w-[200px]" title={profile.resumeFileName}>{profile.resumeFileName}</p>
                      <p className="text-sm text-slate-500">Current CV</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {profile.resumeUrl && (
                      <a
                        href={profile.resumeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 text-sm font-medium text-primary hover:bg-primary/5 rounded-lg transition-colors"
                      >
                        View
                      </a>
                    )}
                    <label className="cursor-pointer px-4 py-2 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors inline-flex items-center gap-2">
                      <Upload className="w-4 h-4" />
                      Replace CV
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.doc,.docx"
                        onChange={handleCVUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="border-2 border-dashed border-slate-200 rounded-lg p-8 text-center">
                  <Upload className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                  <p className="text-slate-600 mb-4">
                    Upload your CV to auto-fill your profile information
                  </p>
                  <label className="cursor-pointer inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-medium rounded-lg hover:bg-primary-hover transition-colors">
                    <Upload className="w-4 h-4" />
                    Upload CV
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx"
                      onChange={handleCVUpload}
                      className="hidden"
                      disabled={isUploadingCV}
                    />
                  </label>
                  <p className="text-xs text-slate-400 mt-3">PDF, DOC, or DOCX (max 10MB)</p>
                </div>
              )}
            </div>
          </div>

          {/* Basic Information */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2">
                <User className="w-5 h-5 text-slate-600" />
                <h2 className="text-lg font-semibold text-slate-900">Basic Information</h2>
              </div>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="fullName" className="block text-sm font-medium text-slate-700 mb-2">Full Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="text"
                      id="fullName"
                      name="fullName"
                      autoComplete="name"
                      value={formData.fullName}
                      onChange={handleInputChange}
                      className="w-full h-11 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-2">Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="email"
                      id="email"
                      name="email"
                      autoComplete="email"
                      value={profile?.email || ""}
                      disabled
                      className="w-full h-11 pl-11 pr-4 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-500"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="phone" className="block text-sm font-medium text-slate-700 mb-2">Phone</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="tel"
                      id="phone"
                      name="phone"
                      autoComplete="tel"
                      value={formData.phone}
                      onChange={handleInputChange}
                      placeholder="+966 XX XXX XXXX"
                      className="w-full h-11 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="location" className="block text-sm font-medium text-slate-700 mb-2">Location</label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="text"
                      id="location"
                      name="location"
                      autoComplete="address-level2"
                      value={formData.location}
                      onChange={handleInputChange}
                      placeholder="City, Country"
                      className="w-full h-11 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="currentTitle" className="block text-sm font-medium text-slate-700 mb-2">Current Title</label>
                  <div className="relative">
                    <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="text"
                      id="currentTitle"
                      name="currentTitle"
                      autoComplete="organization-title"
                      value={formData.currentTitle}
                      onChange={handleInputChange}
                      placeholder="e.g. Software Engineer"
                      className="w-full h-11 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="currentCompany" className="block text-sm font-medium text-slate-700 mb-2">Current Company</label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="text"
                      id="currentCompany"
                      name="currentCompany"
                      autoComplete="organization"
                      value={formData.currentCompany}
                      onChange={handleInputChange}
                      placeholder="Company name"
                      className="w-full h-11 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="linkedinUrl" className="block text-sm font-medium text-slate-700 mb-2">LinkedIn URL</label>
                  <div className="relative">
                    <Linkedin className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="url"
                      id="linkedinUrl"
                      name="linkedinUrl"
                      autoComplete="url"
                      value={formData.linkedinUrl}
                      onChange={handleInputChange}
                      placeholder="https://linkedin.com/in/..."
                      className="w-full h-11 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="portfolioUrl" className="block text-sm font-medium text-slate-700 mb-2">Portfolio URL</label>
                  <div className="relative">
                    <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="url"
                      id="portfolioUrl"
                      name="portfolioUrl"
                      autoComplete="url"
                      value={formData.portfolioUrl}
                      onChange={handleInputChange}
                      placeholder="https://..."
                      className="w-full h-11 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="summary" className="block text-sm font-medium text-slate-700 mb-2">Professional Summary</label>
                <textarea
                  id="summary"
                  name="summary"
                  autoComplete="off"
                  value={formData.summary}
                  onChange={handleInputChange}
                  rows={4}
                  placeholder="Brief summary of your professional background..."
                  className="w-full px-4 py-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all resize-none"
                />
              </div>
            </div>
          </div>

          {/* Skills */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h2 className="text-lg font-semibold text-slate-900">Skills</h2>
            </div>
            <div className="p-6">
              <div className="flex gap-2 mb-4">
                <label htmlFor="skillInput" className="sr-only">Add a skill</label>
                <input
                  type="text"
                  id="skillInput"
                  name="skillInput"
                  autoComplete="off"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && (e.preventDefault(), handleAddSkill())}
                  placeholder="Add a skill..."
                  className="flex-1 h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                />
                <button
                  onClick={handleAddSkill}
                  className="px-4 h-11 bg-primary text-white font-medium rounded-lg hover:bg-primary-hover transition-colors"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {formData.skills.map((skill, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-700 rounded-full text-sm"
                  >
                    {skill}
                    <button
                      onClick={() => handleRemoveSkill(skill)}
                      className="text-slate-400 hover:text-red-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
                {formData.skills.length === 0 && (
                  <p className="text-sm text-slate-400">No skills added yet</p>
                )}
              </div>
            </div>
          </div>

          {/* Experience */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-slate-600" />
                <h2 className="text-lg font-semibold text-slate-900">Work Experience</h2>
              </div>
              <button
                onClick={() => {
                  setEditingExperience(null);
                  setShowExperienceForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/5 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
            <div className="p-6">
              {profile?.experience && profile.experience.length > 0 ? (
                <div className="space-y-4">
                  {profile.experience.map((exp) => (
                    <div key={exp.id} className="p-4 bg-slate-50 rounded-lg">
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="font-medium text-slate-900">{exp.title}</h3>
                          <p className="text-sm text-slate-600">{exp.company}</p>
                          <p className="text-xs text-slate-400 mt-1">
                            {exp.startDate ? new Date(exp.startDate).getFullYear() : ""} - {" "}
                            {exp.isCurrent ? "Present" : exp.endDate ? new Date(exp.endDate).getFullYear() : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setEditingExperience(exp);
                              setShowExperienceForm(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-primary rounded"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteExperience(exp.id)}
                            className="p-1.5 text-slate-400 hover:text-red-500 rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400 text-center py-4">No work experience added yet</p>
              )}
            </div>
          </div>

          {/* Education */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-slate-600" />
                <h2 className="text-lg font-semibold text-slate-900">Education</h2>
              </div>
              <button
                onClick={() => {
                  setEditingEducation(null);
                  setShowEducationForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/5 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
            <div className="p-6">
              {profile?.education && profile.education.length > 0 ? (
                <div className="space-y-4">
                  {profile.education.map((edu) => (
                    <div key={edu.id} className="p-4 bg-slate-50 rounded-lg">
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="font-medium text-slate-900">{edu.institution}</h3>
                          <p className="text-sm text-slate-600">
                            {edu.degree} {edu.field && `in ${edu.field}`}
                          </p>
                          <p className="text-xs text-slate-400 mt-1">
                            {edu.startDate ? new Date(edu.startDate).getFullYear() : ""} - {" "}
                            {edu.endDate ? new Date(edu.endDate).getFullYear() : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setEditingEducation(edu);
                              setShowEducationForm(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-primary rounded"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteEducation(edu.id)}
                            className="p-1.5 text-slate-400 hover:text-red-500 rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400 text-center py-4">No education added yet</p>
              )}
            </div>
          </div>

          {/* Certifications */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-slate-600" />
                <h2 className="text-lg font-semibold text-slate-900">Certifications</h2>
              </div>
              <button
                onClick={() => {
                  setEditingCertification(null);
                  setShowCertificationForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/5 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
            <div className="p-6">
              {profile?.certifications && profile.certifications.length > 0 ? (
                <div className="space-y-4">
                  {profile.certifications.map((cert) => (
                    <div key={cert.id} className="p-4 bg-slate-50 rounded-lg">
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-medium text-slate-900">{cert.name}</h3>
                          {cert.issuer && <p className="text-sm text-slate-600">{cert.issuer}</p>}
                          <div className="flex items-center gap-3 mt-1">
                            {cert.issueDate && (
                              <p className="text-xs text-slate-400">
                                Issued: {new Date(cert.issueDate).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                              </p>
                            )}
                            {cert.expiryDate && (
                              <p className="text-xs text-slate-400">
                                Expires: {new Date(cert.expiryDate).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                              </p>
                            )}
                          </div>
                          {cert.credentialId && (
                            <p className="text-xs text-slate-400 mt-1">
                              Credential ID: {cert.credentialId}
                            </p>
                          )}
                          {cert.credentialUrl && (
                            <a
                              href={cert.credentialUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              View Credential
                            </a>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setEditingCertification(cert);
                              setShowCertificationForm(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-primary rounded"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteCertification(cert.id)}
                            className="p-1.5 text-slate-400 hover:text-red-500 rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400 text-center py-4">No certifications added yet</p>
              )}
            </div>
          </div>

          {/* Save Button */}
          <div className="flex justify-end">
            <button
              onClick={handleSaveProfile}
              disabled={isSaving}
              className={clsx(
                "inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-medium rounded-lg transition-all",
                isSaving ? "opacity-50 cursor-not-allowed" : "hover:bg-primary-hover shadow-sm hover:shadow"
              )}
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Save Profile
                </>
              )}
            </button>
          </div>
        </div>

        {/* Education Form Modal */}
        {showEducationForm && (
          <EducationFormModal
            education={editingEducation}
            onSave={handleSaveEducation}
            onClose={() => {
              setShowEducationForm(false);
              setEditingEducation(null);
            }}
          />
        )}

        {/* Experience Form Modal */}
        {showExperienceForm && (
          <ExperienceFormModal
            experience={editingExperience}
            onSave={handleSaveExperience}
            onClose={() => {
              setShowExperienceForm(false);
              setEditingExperience(null);
            }}
          />
        )}

        {/* Certification Form Modal */}
        {showCertificationForm && (
          <CertificationFormModal
            certification={editingCertification}
            onSave={handleSaveCertification}
            onClose={() => {
              setShowCertificationForm(false);
              setEditingCertification(null);
            }}
          />
        )}

        {/* CV Review Modal */}
        {showCVReviewModal && parsedCVData && (
          <CVReviewModal
            parsedData={parsedCVData}
            fileName={cvFileName || "CV"}
            file={pendingCVFile}
            isUploading={isUploadingCV}
            onConfirm={handleConfirmCVSave}
            onCancel={handleCancelCVReview}
          />
        )}
      </div>
    </PortalLayout>
  );
}

// Education Form Modal Component
function EducationFormModal({
  education,
  onSave,
  onClose,
}: {
  education: Education | null;
  onSave: (edu: Partial<Education>) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    institution: education?.institution || "",
    degree: education?.degree || "",
    field: education?.field || "",
    startDate: education?.startDate ? education.startDate.split("T")[0] : "",
    endDate: education?.endDate ? education.endDate.split("T")[0] : "",
    grade: education?.grade || "",
  });

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">
            {education ? "Edit Education" : "Add Education"}
          </h3>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Institution *</label>
            <input
              type="text"
              value={form.institution}
              onChange={(e) => setForm((p) => ({ ...p, institution: e.target.value }))}
              className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              placeholder="University or School name"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Degree</label>
              <input
                type="text"
                value={form.degree}
                onChange={(e) => setForm((p) => ({ ...p, degree: e.target.value }))}
                className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                placeholder="e.g. Bachelor's"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Field of Study</label>
              <input
                type="text"
                value={form.field}
                onChange={(e) => setForm((p) => ({ ...p, field: e.target.value }))}
                className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                placeholder="e.g. Computer Science"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">End Date</label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Grade/GPA</label>
            <input
              type="text"
              value={form.grade}
              onChange={(e) => setForm((p) => ({ ...p, grade: e.target.value }))}
              className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              placeholder="e.g. 3.8 GPA"
            />
          </div>
        </div>
        <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onSave(form)}
            disabled={!form.institution}
            className="px-4 py-2 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50"
          >
            {education ? "Update" : "Add"} Education
          </button>
        </div>
      </div>
    </div>
  );
}

// Experience Form Modal Component
function ExperienceFormModal({
  experience,
  onSave,
  onClose,
}: {
  experience: Experience | null;
  onSave: (exp: Partial<Experience>) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    title: experience?.title || "",
    company: experience?.company || "",
    location: experience?.location || "",
    startDate: experience?.startDate ? experience.startDate.split("T")[0] : "",
    endDate: experience?.endDate ? experience.endDate.split("T")[0] : "",
    isCurrent: experience?.isCurrent || false,
    description: experience?.description || "",
  });

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">
            {experience ? "Edit Experience" : "Add Experience"}
          </h3>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Job Title *</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              placeholder="e.g. Software Engineer"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Company *</label>
            <input
              type="text"
              value={form.company}
              onChange={(e) => setForm((p) => ({ ...p, company: e.target.value }))}
              className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              placeholder="Company name"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
              className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              placeholder="City, Country"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
                className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">End Date</label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                disabled={form.isCurrent}
                className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none disabled:bg-slate-50 disabled:text-slate-400"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="isCurrent"
              checked={form.isCurrent}
              onChange={(e) => setForm((p) => ({ ...p, isCurrent: e.target.checked, endDate: "" }))}
              className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary"
            />
            <label htmlFor="isCurrent" className="text-sm text-slate-600">
              I currently work here
            </label>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              rows={3}
              className="w-full px-4 py-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none resize-none"
              placeholder="Describe your role and responsibilities..."
            />
          </div>
        </div>
        <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onSave(form)}
            disabled={!form.title || !form.company}
            className="px-4 py-2 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50"
          >
            {experience ? "Update" : "Add"} Experience
          </button>
        </div>
      </div>
    </div>
  );
}

// Certification Form Modal Component
function CertificationFormModal({
  certification,
  onSave,
  onClose,
}: {
  certification: Certification | null;
  onSave: (cert: Partial<Certification>) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    name: certification?.name || "",
    issuer: certification?.issuer || "",
    issueDate: certification?.issueDate ? certification.issueDate.split("T")[0] : "",
    expiryDate: certification?.expiryDate ? certification.expiryDate.split("T")[0] : "",
    credentialId: certification?.credentialId || "",
    credentialUrl: certification?.credentialUrl || "",
  });

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">
            {certification ? "Edit Certification" : "Add Certification"}
          </h3>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Certification Name *</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              placeholder="e.g. AWS Solutions Architect Professional"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Issuing Organization</label>
            <input
              type="text"
              value={form.issuer}
              onChange={(e) => setForm((p) => ({ ...p, issuer: e.target.value }))}
              className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              placeholder="e.g. Amazon Web Services"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Issue Date</label>
              <input
                type="date"
                value={form.issueDate}
                onChange={(e) => setForm((p) => ({ ...p, issueDate: e.target.value }))}
                className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Expiry Date</label>
              <input
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm((p) => ({ ...p, expiryDate: e.target.value }))}
                className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              />
              <p className="text-xs text-slate-400 mt-1">Leave empty if no expiry</p>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Credential ID</label>
            <input
              type="text"
              value={form.credentialId}
              onChange={(e) => setForm((p) => ({ ...p, credentialId: e.target.value }))}
              className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              placeholder="e.g. ABC123XYZ"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Credential URL</label>
            <input
              type="url"
              value={form.credentialUrl}
              onChange={(e) => setForm((p) => ({ ...p, credentialUrl: e.target.value }))}
              className="w-full h-11 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              placeholder="https://..."
            />
            <p className="text-xs text-slate-400 mt-1">Link to verify the credential</p>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onSave(form)}
            disabled={!form.name}
            className="px-4 py-2 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50"
          >
            {certification ? "Update" : "Add"} Certification
          </button>
        </div>
      </div>
    </div>
  );
}

// CV Review Modal Component - Dual-pane: CV preview on left, editable fields on right
function CVReviewModal({
  parsedData,
  fileName,
  file,
  isUploading,
  onConfirm,
  onCancel,
}: {
  parsedData: ParsedCVDataType;
  fileName: string;
  file: File | null;
  isUploading: boolean;
  onConfirm: (data: ParsedCVDataType) => void;
  onCancel: () => void;
}) {
  const [editedData, setEditedData] = useState<ParsedCVDataType>(parsedData);
  const [cvPreviewUrl, setCvPreviewUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<"pdf" | "html" | null>(null);

  useEffect(() => {
    if (!file) {
      setCvPreviewUrl(null);
      setPreviewType(null);
      return;
    }

    if (file.type === "application/pdf") {
      const url = URL.createObjectURL(file);
      setCvPreviewUrl(url);
      setPreviewType("pdf");
      return () => URL.revokeObjectURL(url);
    }

    if (
      file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      file.type === "application/msword"
    ) {
      let revoke: (() => void) | undefined;
      file.arrayBuffer().then((arrayBuffer) => {
        return mammoth.convertToHtml({ arrayBuffer });
      }).then((result) => {
        const html = `<!DOCTYPE html><html><head><style>body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;line-height:1.6;color:#1f2937;max-width:100%;font-size:14px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #d1d5db;padding:6px 10px}h1,h2,h3{margin-top:1em}ul,ol{padding-left:1.5em}p{margin:0.5em 0}</style></head><body>${result.value}</body></html>`;
        const blob = new Blob([html], { type: "text/html" });
        const url = URL.createObjectURL(blob);
        setCvPreviewUrl(url);
        setPreviewType("html");
        revoke = () => URL.revokeObjectURL(url);
      }).catch(() => {
        setCvPreviewUrl(null);
        setPreviewType(null);
      });
      return () => { revoke?.(); };
    }

    setCvPreviewUrl(null);
    setPreviewType(null);
  }, [file]);

  const hasPreview = !!cvPreviewUrl;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className={clsx(
        "bg-white rounded-xl w-full max-h-[90vh] overflow-hidden flex flex-col",
        hasPreview ? "max-w-7xl" : "max-w-3xl"
      )}>
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50 flex-shrink-0">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Review Parsed CV Data</h3>
            <p className="text-sm text-slate-500 mt-0.5">
              Verify and edit the information extracted from <span className="font-medium">{fileName}</span>
            </p>
          </div>
          <button
            onClick={onCancel}
            disabled={isUploading}
            className="p-2 text-slate-400 hover:text-slate-600 rounded disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body — dual pane */}
        <div className={clsx(
          "flex-1 overflow-hidden p-6",
          hasPreview ? "flex flex-col md:flex-row gap-6" : "flex flex-col"
        )}>
          {/* Left pane: Document preview */}
          {hasPreview && cvPreviewUrl ? (
            <div className="w-full md:w-1/2 flex-shrink-0 border border-slate-200 rounded-lg overflow-hidden bg-slate-100 min-h-[400px] relative">
              {previewType === "pdf" ? (
                <div className="absolute inset-0 overflow-hidden">
                  <iframe
                    src={`${cvPreviewUrl}#navpanes=0&scrollbar=1&view=FitH`}
                    title="CV Preview"
                    className="w-full border-0"
                    style={{ height: "calc(100% + 40px)", marginTop: "-40px" }}
                  />
                </div>
              ) : (
                <iframe
                  src={cvPreviewUrl}
                  title="CV Preview"
                  className="absolute inset-0 w-full h-full border-0"
                  sandbox="allow-same-origin"
                />
              )}
            </div>
          ) : null}

          {/* Right pane: CVReviewPane */}
          <div className={clsx(
            "flex-1 min-w-0 min-h-0",
            hasPreview && "overflow-hidden"
          )}>
            <CVReviewPane
              parsedData={editedData as CVParsedData}
              onDataChange={(updated) => setEditedData(updated as unknown as ParsedCVDataType)}
              onConfirm={() => onConfirm(editedData)}
              isSubmitting={isUploading}
              confirmLabel="Save to Profile"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
