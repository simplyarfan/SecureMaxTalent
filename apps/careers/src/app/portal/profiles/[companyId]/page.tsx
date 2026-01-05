"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import {
  Briefcase,
  ArrowLeft,
  User,
  Phone,
  MapPin,
  Linkedin,
  Globe,
  FileText,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Upload,
  X,
  Building2,
  Trash2,
  Save,
} from "lucide-react";
import { clsx } from "clsx";

interface Attachment {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  createdAt: string;
}

interface CandidateProfile {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  currentTitle?: string;
  currentCompany?: string;
  experienceYears?: number;
  skills: string[];
  summary?: string;
  company: {
    id: string;
    name: string;
    logoUrl?: string;
  };
  attachments: Attachment[];
}

interface UserData {
  id: string;
  email: string;
  fullName: string;
}

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to fetch");
  return res.json();
};

const skillSuggestions = [
  "JavaScript",
  "TypeScript",
  "React",
  "Next.js",
  "Node.js",
  "Python",
  "Java",
  "SQL",
  "AWS",
  "Docker",
];

export default function EditCandidateProfilePage() {
  const router = useRouter();
  const params = useParams();
  const companyId = params.companyId as string;

  // Fetch user data
  const { data: userData, error: userError } = useSWR<{ success: boolean; data: UserData }>(
    "/api/portal/auth/me",
    fetcher
  );

  // Fetch profile data
  const { data: profileData, isLoading, mutate } = useSWR<{ success: boolean; data: CandidateProfile }>(
    companyId ? `/api/portal/candidate-profile/${companyId}` : null,
    fetcher
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState<string | null>(null);
  const [skillInput, setSkillInput] = useState("");

  const [formData, setFormData] = useState({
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

  // Populate form with profile data
  useEffect(() => {
    if (profileData?.data) {
      const p = profileData.data;
      setFormData({
        phone: p.phone || "",
        location: p.location || "",
        linkedinUrl: p.linkedinUrl || "",
        portfolioUrl: p.portfolioUrl || "",
        skills: p.skills || [],
        experienceYears: p.experienceYears?.toString() || "",
        currentTitle: p.currentTitle || "",
        currentCompany: p.currentCompany || "",
        summary: p.summary || "",
      });
    }
  }, [profileData]);

  // Redirect if not authenticated
  useEffect(() => {
    if (userError) {
      router.push("/portal/login");
    }
  }, [userError, router]);

  // Redirect if profile not found
  useEffect(() => {
    if (!isLoading && !profileData?.data) {
      router.push("/portal/profiles");
    }
  }, [isLoading, profileData, router]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setSubmitSuccess(false);
  };

  const handleAddSkill = (skill: string) => {
    const trimmedSkill = skill.trim();
    if (trimmedSkill && !formData.skills.includes(trimmedSkill)) {
      setFormData((prev) => ({
        ...prev,
        skills: [...prev.skills, trimmedSkill],
      }));
    }
    setSkillInput("");
    setSubmitSuccess(false);
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    setFormData((prev) => ({
      ...prev,
      skills: prev.skills.filter((skill) => skill !== skillToRemove),
    }));
    setSubmitSuccess(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const allowedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!allowedTypes.includes(file.type)) {
      setSubmitError("Please upload a PDF or Word document");
      return;
    }
    // Validate file size (10MB)
    if (file.size > 10 * 1024 * 1024) {
      setSubmitError("File size must be less than 10MB");
      return;
    }

    setIsUploading(true);
    setSubmitError("");

    try {
      const formDataUpload = new FormData();
      formDataUpload.append("file", file);
      formDataUpload.append("fileType", "resume");

      const response = await fetch(`/api/portal/candidate-profile/${companyId}/attachments`, {
        method: "POST",
        body: formDataUpload,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to upload file");
      }

      mutate();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to upload file");
    } finally {
      setIsUploading(false);
      // Reset file input
      e.target.value = "";
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    setDeletingAttachmentId(attachmentId);
    setSubmitError("");

    try {
      const response = await fetch(
        `/api/portal/candidate-profile/${companyId}/attachments/${attachmentId}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to delete file");
      }

      mutate();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to delete file");
    } finally {
      setDeletingAttachmentId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError("");
    setSubmitSuccess(false);

    try {
      const response = await fetch(`/api/portal/candidate-profile/${companyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          experienceYears: formData.experienceYears ? parseInt(formData.experienceYears) : null,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to update profile");
      }

      setSubmitSuccess(true);
      mutate();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Loading state
  if (isLoading || !userData?.data || !profileData?.data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const profile = profileData.data;
  const user = userData.data;

  return (
    <div className="min-h-screen bg-[#F9FAFB]">
      {/* Header */}
      <header className="bg-white border-b border-[#E5E7EB]">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/portal" className="flex items-center gap-2">
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
              <Briefcase className="w-4 h-4 text-white" />
            </div>
            <span className="text-lg font-bold text-[#1F2937]">Candidate Portal</span>
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        {/* Back Link */}
        <Link
          href="/portal/profiles"
          className="inline-flex items-center gap-1 text-sm text-[#6B7280] hover:text-primary mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Profiles
        </Link>

        {/* Company Info */}
        <div className="bg-white rounded-lg border border-[#E5E7EB] p-4 mb-6 flex items-center gap-3">
          {profile.company.logoUrl ? (
            <img
              src={profile.company.logoUrl}
              alt={profile.company.name}
              className="w-12 h-12 rounded-lg object-contain bg-[#F9FAFB]"
            />
          ) : (
            <div className="w-12 h-12 rounded-lg bg-[#F3F4F6] flex items-center justify-center">
              <Building2 className="w-6 h-6 text-[#9CA3AF]" />
            </div>
          )}
          <div>
            <p className="text-sm text-[#6B7280]">Editing profile for</p>
            <p className="font-semibold text-[#1F2937]">{profile.company.name}</p>
          </div>
        </div>

        <h1 className="text-2xl font-bold text-[#1F2937] mb-6">Edit Profile</h1>

        {/* Profile Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {submitError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-sm text-red-600">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {submitError}
            </div>
          )}

          {submitSuccess && (
            <div className="p-3 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2 text-sm text-green-600">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              Profile updated successfully
            </div>
          )}

          {/* Basic Info */}
          <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
            <h2 className="text-lg font-semibold text-[#1F2937] mb-4">Basic Information</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Name (readonly) */}
              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                  <input
                    type="text"
                    value={user.fullName}
                    disabled
                    className="w-full h-11 pl-10 pr-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] text-sm text-[#6B7280]"
                  />
                </div>
              </div>

              {/* Phone */}
              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleInputChange}
                    placeholder="+966 XX XXX XXXX"
                    className="w-full h-11 pl-10 pr-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                  />
                </div>
              </div>

              {/* Location */}
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-[#374151] mb-1">
                  Location
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                  <input
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleInputChange}
                    placeholder="City, Country"
                    className="w-full h-11 pl-10 pr-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Professional Info */}
          <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
            <h2 className="text-lg font-semibold text-[#1F2937] mb-4">Professional Details</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1">
                  Current Job Title
                </label>
                <input
                  type="text"
                  name="currentTitle"
                  value={formData.currentTitle}
                  onChange={handleInputChange}
                  placeholder="e.g. Software Engineer"
                  className="w-full h-11 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1">
                  Current Company
                </label>
                <input
                  type="text"
                  name="currentCompany"
                  value={formData.currentCompany}
                  onChange={handleInputChange}
                  placeholder="e.g. Tech Corp"
                  className="w-full h-11 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1">
                  Years of Experience
                </label>
                <select
                  name="experienceYears"
                  value={formData.experienceYears}
                  onChange={handleInputChange}
                  className="w-full h-11 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none bg-white"
                >
                  <option value="">Select...</option>
                  <option value="0">Less than 1 year</option>
                  <option value="1">1-2 years</option>
                  <option value="3">3-5 years</option>
                  <option value="6">6-10 years</option>
                  <option value="10">10+ years</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1">
                  LinkedIn Profile
                </label>
                <div className="relative">
                  <Linkedin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                  <input
                    type="url"
                    name="linkedinUrl"
                    value={formData.linkedinUrl}
                    onChange={handleInputChange}
                    placeholder="https://linkedin.com/in/yourprofile"
                    className="w-full h-11 pl-10 pr-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-[#374151] mb-1">
                  Portfolio / Website
                </label>
                <div className="relative">
                  <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                  <input
                    type="url"
                    name="portfolioUrl"
                    value={formData.portfolioUrl}
                    onChange={handleInputChange}
                    placeholder="https://yourportfolio.com"
                    className="w-full h-11 pl-10 pr-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Skills */}
          <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
            <h2 className="text-lg font-semibold text-[#1F2937] mb-4">Skills</h2>

            {formData.skills.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-4">
                {formData.skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-primary/10 text-primary rounded-full text-sm"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      className="hover:bg-primary/20 rounded-full p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddSkill(skillInput);
                  }
                }}
                placeholder="Type a skill and press Enter"
                className="flex-1 h-11 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              />
              <button
                type="button"
                onClick={() => handleAddSkill(skillInput)}
                className="px-4 h-11 bg-[#F3F4F6] text-[#374151] rounded-lg text-sm font-medium hover:bg-[#E5E7EB] transition-colors"
              >
                Add
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className="text-xs text-[#6B7280]">Suggestions:</span>
              {skillSuggestions
                .filter((s) => !formData.skills.includes(s))
                .slice(0, 5)
                .map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => handleAddSkill(skill)}
                    className="text-xs px-2 py-1 text-[#6B7280] border border-[#E5E7EB] rounded-full hover:border-primary hover:text-primary transition-colors"
                  >
                    + {skill}
                  </button>
                ))}
            </div>
          </div>

          {/* Summary */}
          <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
            <h2 className="text-lg font-semibold text-[#1F2937] mb-4">Professional Summary</h2>

            <textarea
              name="summary"
              value={formData.summary}
              onChange={handleInputChange}
              rows={4}
              placeholder="Brief overview of your professional background, key achievements, and career goals..."
              className="w-full px-3 py-2.5 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none"
            />
          </div>

          {/* Documents */}
          <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
            <h2 className="text-lg font-semibold text-[#1F2937] mb-4">Documents</h2>

            {/* Existing Attachments */}
            {profile.attachments.length > 0 && (
              <div className="space-y-3 mb-4">
                {profile.attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between p-3 bg-[#F9FAFB] rounded-lg border border-[#E5E7EB]"
                  >
                    <div className="flex items-center gap-3">
                      <FileText className="w-5 h-5 text-primary" />
                      <div>
                        <p className="text-sm font-medium text-[#1F2937]">{att.fileName}</p>
                        <p className="text-xs text-[#6B7280]">
                          {(att.fileSize / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAttachment(att.id)}
                      disabled={deletingAttachmentId === att.id}
                      className={clsx(
                        "p-1.5 rounded transition-colors",
                        deletingAttachmentId === att.id
                          ? "text-gray-400 cursor-not-allowed"
                          : "text-red-500 hover:bg-red-50"
                      )}
                    >
                      {deletingAttachmentId === att.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Upload New */}
            {profile.attachments.length < 3 && (
              <label
                className={clsx(
                  "flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-lg transition-colors",
                  isUploading
                    ? "border-[#E5E7EB] cursor-not-allowed"
                    : "border-[#E5E7EB] hover:border-primary/50 cursor-pointer"
                )}
              >
                {isUploading ? (
                  <Loader2 className="w-8 h-8 text-primary animate-spin mb-2" />
                ) : (
                  <Upload className="w-8 h-8 text-[#9CA3AF] mb-2" />
                )}
                <span className="text-sm text-[#374151] font-medium">
                  {isUploading ? "Uploading..." : "Click to upload document"}
                </span>
                <span className="text-xs text-[#6B7280] mt-1">
                  PDF or Word document (max 10MB) · {3 - profile.attachments.length} remaining
                </span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  onChange={handleFileChange}
                  disabled={isUploading}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Submit Button */}
          <div className="flex justify-end gap-3">
            <Link
              href="/portal/profiles"
              className="px-6 py-3 text-[#374151] font-medium rounded-lg border border-[#E5E7EB] hover:bg-[#F9FAFB] transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isSubmitting}
              className={clsx(
                "px-6 py-3 bg-primary text-white font-medium rounded-lg transition-colors inline-flex items-center gap-2",
                isSubmitting ? "opacity-50 cursor-not-allowed" : "hover:bg-primary/90"
              )}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
