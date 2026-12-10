"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import {
  Upload,
  Loader2,
  Save,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";
import { clsx } from "clsx";
import { PortalLayout } from "@/components/PortalLayout";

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

  // Save the CV exactly as uploaded. Nothing is read or extracted from it.
  const handleCVUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["pdf", "doc", "docx"].includes(ext)) {
      setSaveMessage({ type: "error", text: "Please upload a PDF, DOC, or DOCX file." });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setSaveMessage({ type: "error", text: "File size must be less than 10MB." });
      return;
    }

    setCvFileName(file.name);
    setCvValidationStatus("valid");
    setCvValidationError(null);
    setIsUploadingCV(true);
    setSaveMessage(null);

    try {
      const body = new FormData();
      body.append("cv", file);
      const response = await fetch("/api/portal/my-profile/cv", { method: "POST", body });
      const result = (await safeJsonParse(response)) as { success: boolean; error?: string };

      if (!response.ok || !result.success) {
        setCvValidationStatus("invalid");
        setCvValidationError(result.error || "We couldn't save this file.");
        return;
      }

      setSaveMessage({ type: "success", text: "CV saved. It will be used when you apply." });
      setCvValidationStatus("idle");
      setCvFileName(null);
      mutate();
    } catch (err) {
      setCvValidationStatus("invalid");
      setCvValidationError(err instanceof Error ? err.message : "Failed to upload CV");
    } finally {
      setIsUploadingCV(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };



  if (isLoading) {
    return (
      <PortalLayout>
        <div className="mx-auto w-full max-w-content px-5 py-10 sm:px-8 lg:px-12 [&>*]:max-w-3xl">
          {/* Header Skeleton */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-lg bg-line animate-pulse" />
              <div>
                <div className="h-7 w-32 bg-line rounded animate-pulse" />
                <div className="h-4 w-56 bg-line rounded mt-2 animate-pulse" />
              </div>
            </div>
          </div>

          {/* Basic Info Card Skeleton */}
          <div className="bg-white rounded-2xl border border-line p-6 mb-6">
            <div className="h-5 w-32 bg-line rounded mb-6 animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[1, 2, 3, 4].map((i) => (
                <div key={i}>
                  <div className="h-4 w-24 bg-line rounded mb-2 animate-pulse" />
                  <div className="h-11 w-full bg-line rounded-lg animate-pulse" />
                </div>
              ))}
            </div>
          </div>

          {/* Professional Info Skeleton */}
          <div className="bg-white rounded-2xl border border-line p-6 mb-6">
            <div className="h-5 w-40 bg-line rounded mb-6 animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[1, 2, 3, 4].map((i) => (
                <div key={i}>
                  <div className="h-4 w-28 bg-line rounded mb-2 animate-pulse" />
                  <div className="h-11 w-full bg-line rounded-lg animate-pulse" />
                </div>
              ))}
            </div>
            <div className="mt-6">
              <div className="h-4 w-20 bg-line rounded mb-2 animate-pulse" />
              <div className="h-24 w-full bg-line rounded-lg animate-pulse" />
            </div>
          </div>

          {/* Skills Skeleton */}
          <div className="bg-white rounded-2xl border border-line p-6 mb-6">
            <div className="h-5 w-16 bg-line rounded mb-6 animate-pulse" />
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-8 w-20 bg-line rounded-full animate-pulse" />
              ))}
            </div>
          </div>

        </div>
      </PortalLayout>
    );
  }

  const profile = data?.data;

  return (
    <PortalLayout>
      <div className="mx-auto w-full max-w-content px-5 py-10 sm:px-8 lg:px-12 [&>*]:max-w-3xl">
        {/* Page Header */}
        <div className="mb-8">
          <p className="eyebrow mb-3">Profile</p>
          <h1 className="text-[32px] font-semibold leading-[1.05] tracking-tightest text-ink sm:text-[40px]">My profile</h1>
          <p className="mt-2 text-[15px] text-ink-muted">This is what the hiring team sees when you apply.</p>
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
          {/* CV: stored exactly as uploaded */}
          <div className="rounded-2xl border border-line bg-white p-6">
            <div className="mb-4">
              <h2 className="text-[16px] font-semibold text-ink">CV</h2>
              <p className="mt-1 text-[13.5px] text-ink-muted">Sent with every application, exactly as you upload it. PDF, DOC or DOCX, up to 10 MB.</p>
            </div>
            <input
              ref={fileInputRef}
              id="cv-input"
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={handleCVUpload}
              className="hidden"
              disabled={isUploadingCV}
            />
            {isUploadingCV || profile?.resumeFileName ? (
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line p-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-black/[0.04] text-[11px] font-semibold uppercase text-ink-muted">
                  {((isUploadingCV ? cvFileName : profile?.resumeFileName) || "").split(".").pop()?.slice(0, 4) || "CV"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium text-ink">{isUploadingCV ? cvFileName : profile?.resumeFileName}</p>
                  <p className="text-[13px] text-ink-muted">{isUploadingCV ? "Uploading…" : "Current CV"}</p>
                </div>
                {isUploadingCV ? (
                  <Loader2 className="h-5 w-5 animate-spin text-ink-soft" aria-hidden="true" />
                ) : (
                  <div className="flex items-center gap-2">
                    <a href="/api/portal/my-profile/cv/file" target="_blank" rel="noopener noreferrer" className="btn-ghost btn-sm">
                      View
                    </a>
                    <label htmlFor="cv-input" className="btn-secondary btn-sm cursor-pointer">
                      Replace
                    </label>
                  </div>
                )}
              </div>
            ) : (
              <label
                htmlFor="cv-input"
                className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-[#c6c6cd] px-6 py-10 text-center transition-colors hover:border-ink hover:bg-surface/60"
              >
                <Upload className="h-5 w-5 text-ink-muted" aria-hidden="true" />
                <span className="text-[14px] font-medium text-ink">Upload your CV</span>
                <span className="text-[13px] text-ink-muted">Click to choose a file</span>
              </label>
            )}
            {cvValidationStatus === "invalid" && cvValidationError && (
              <p role="alert" className="mt-3 text-[13px] text-red-700">{cvValidationError}</p>
            )}
          </div>

          {/* Basic Information */}
          <div className="bg-white rounded-2xl border border-line overflow-hidden">
            <div className="px-6 pt-5">
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-semibold text-ink">Basic information</h2>
              </div>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="fullName" className="block text-sm font-medium text-ink mb-2">Full name</label>
                  <div className="relative">
                    <input
                      type="text"
                      id="fullName"
                      name="fullName"
                      autoComplete="name"
                      value={formData.fullName}
                      onChange={handleInputChange}
                      className="w-full h-11 rounded-[10px] border border-[#c6c6cd] bg-white px-3.5 text-[14px] text-ink placeholder:text-ink-soft outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/10"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-ink mb-2">Email</label>
                  <div className="relative">
                    <input
                      type="email"
                      id="email"
                      name="email"
                      autoComplete="email"
                      value={profile?.email || ""}
                      disabled
                      className="w-full h-11 rounded-[10px] border border-line bg-surface px-3.5 text-[14px] text-ink-muted"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="phone" className="block text-sm font-medium text-ink mb-2">Phone</label>
                  <div className="relative">
                    <input
                      type="tel"
                      id="phone"
                      name="phone"
                      autoComplete="tel"
                      value={formData.phone}
                      onChange={handleInputChange}
                      placeholder="+966 XX XXX XXXX"
                      className="w-full h-11 rounded-[10px] border border-[#c6c6cd] bg-white px-3.5 text-[14px] text-ink placeholder:text-ink-soft outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/10"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="location" className="block text-sm font-medium text-ink mb-2">Location</label>
                  <div className="relative">
                    <input
                      type="text"
                      id="location"
                      name="location"
                      autoComplete="address-level2"
                      value={formData.location}
                      onChange={handleInputChange}
                      placeholder="City, Country"
                      className="w-full h-11 rounded-[10px] border border-[#c6c6cd] bg-white px-3.5 text-[14px] text-ink placeholder:text-ink-soft outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/10"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="currentTitle" className="block text-sm font-medium text-ink mb-2">Current title</label>
                  <div className="relative">
                    <input
                      type="text"
                      id="currentTitle"
                      name="currentTitle"
                      autoComplete="organization-title"
                      value={formData.currentTitle}
                      onChange={handleInputChange}
                      placeholder="e.g. Software Engineer"
                      className="w-full h-11 rounded-[10px] border border-[#c6c6cd] bg-white px-3.5 text-[14px] text-ink placeholder:text-ink-soft outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/10"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="currentCompany" className="block text-sm font-medium text-ink mb-2">Current company</label>
                  <div className="relative">
                    <input
                      type="text"
                      id="currentCompany"
                      name="currentCompany"
                      autoComplete="organization"
                      value={formData.currentCompany}
                      onChange={handleInputChange}
                      placeholder="Company name"
                      className="w-full h-11 rounded-[10px] border border-[#c6c6cd] bg-white px-3.5 text-[14px] text-ink placeholder:text-ink-soft outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/10"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="linkedinUrl" className="block text-sm font-medium text-ink mb-2">LinkedIn</label>
                  <div className="relative">
                    <input
                      type="url"
                      id="linkedinUrl"
                      name="linkedinUrl"
                      autoComplete="url"
                      value={formData.linkedinUrl}
                      onChange={handleInputChange}
                      placeholder="https://linkedin.com/in/..."
                      className="w-full h-11 rounded-[10px] border border-[#c6c6cd] bg-white px-3.5 text-[14px] text-ink placeholder:text-ink-soft outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/10"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="portfolioUrl" className="block text-sm font-medium text-ink mb-2">Portfolio</label>
                  <div className="relative">
                    <input
                      type="url"
                      id="portfolioUrl"
                      name="portfolioUrl"
                      autoComplete="url"
                      value={formData.portfolioUrl}
                      onChange={handleInputChange}
                      placeholder="https://..."
                      className="w-full h-11 rounded-[10px] border border-[#c6c6cd] bg-white px-3.5 text-[14px] text-ink placeholder:text-ink-soft outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/10"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="summary" className="block text-sm font-medium text-ink mb-2">Summary</label>
                <textarea
                  id="summary"
                  name="summary"
                  autoComplete="off"
                  value={formData.summary}
                  onChange={handleInputChange}
                  rows={4}
                  placeholder="Brief summary of your professional background..."
                  className="w-full resize-none rounded-[10px] border border-[#c6c6cd] bg-white px-3.5 py-2.5 text-[14px] text-ink placeholder:text-ink-soft outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/10"
                />
              </div>
            </div>
          </div>

          {/* Skills */}
          <div className="bg-white rounded-2xl border border-line overflow-hidden">
            <div className="px-6 pt-5">
              <h2 className="text-[16px] font-semibold text-ink">Skills</h2>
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
                  className="flex-1 h-11 px-4 rounded-lg border border-line text-sm focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none transition-all"
                />
                <button
                  onClick={handleAddSkill}
                  className="btn-primary h-11"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {formData.skills.map((skill, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-black/[0.04] text-ink rounded-full text-sm"
                  >
                    {skill}
                    <button
                      onClick={() => handleRemoveSkill(skill)}
                      aria-label={`Remove ${skill}`}
                      type="button"
                      className="text-ink-soft hover:text-red-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
                {formData.skills.length === 0 && (
                  <p className="text-sm text-ink-soft">No skills added yet</p>
                )}
              </div>
            </div>
          </div>

          {/* Save Button */}
          <div className="flex justify-end">
            <button
              onClick={handleSaveProfile}
              disabled={isSaving}
              className={clsx(
                "btn-primary",
                isSaving ? "opacity-50 cursor-not-allowed" : ""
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
                  Save profile
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </PortalLayout>
  );
}
