"use client";

import { Suspense, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import {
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
  Sparkles,
  Plus,
  Trash2,
  GraduationCap,
  Briefcase,
  Calendar,
} from "lucide-react";
import Image from "next/image";
import { clsx } from "clsx";

interface UserData {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
}

interface Company {
  id: string;
  name: string;
  logoUrl?: string | null;
}

interface EducationEntry {
  institution: string;
  degree: string;
  field: string;
  startDate: string;
  endDate: string;
  grade: string;
}

interface ExperienceEntry {
  title: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  description: string;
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
  "Kubernetes",
  "Git",
  "Agile",
  "Project Management",
  "Communication",
  "Leadership",
  "Problem Solving",
  "Team Collaboration",
];

function CreateCandidateProfileForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const companyId = searchParams.get("companyId");
  const returnUrl = searchParams.get("returnUrl");

  // Fetch user data
  const { data: userData, error: userError } = useSWR<{ success: boolean; data: UserData }>(
    "/api/portal/auth/me",
    fetcher
  );

  // Fetch company data
  const { data: companyData, isLoading: isLoadingCompany } = useSWR<{ success: boolean; data: Company }>(
    companyId ? `/api/careers/companies/${companyId}` : null,
    fetcher
  );

  // Check if profile already exists
  const { data: existingProfile, isLoading: isCheckingProfile } = useSWR<{ success: boolean; data: unknown }>(
    companyId ? `/api/portal/candidate-profile/${companyId}` : null,
    fetcher
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [skillInput, setSkillInput] = useState("");
  const [isParsing, setIsParsing] = useState(false);
  const [parseSuccess, setParseSuccess] = useState(false);

  const emptyEducation: EducationEntry = {
    institution: "",
    degree: "",
    field: "",
    startDate: "",
    endDate: "",
    grade: "",
  };

  const emptyExperience: ExperienceEntry = {
    title: "",
    company: "",
    location: "",
    startDate: "",
    endDate: "",
    isCurrent: false,
    description: "",
  };

  const [formData, setFormData] = useState({
    fullName: "",
    phone: "",
    location: "",
    linkedinUrl: "",
    portfolioUrls: [""] as string[],
    skills: [] as string[],
    experienceYears: "",
    currentTitle: "",
    currentCompany: "",
    summary: "",
    education: [{ ...emptyEducation }] as EducationEntry[],
    experience: [{ ...emptyExperience }] as ExperienceEntry[],
  });

  // Pre-fill from user data
  useEffect(() => {
    if (userData?.data) {
      setFormData((prev) => ({
        ...prev,
        fullName: userData.data.fullName || "",
        phone: userData.data.phone || "",
      }));
    }
  }, [userData]);

  // Redirect if not authenticated
  useEffect(() => {
    if (userError) {
      router.push(`/portal/login?returnUrl=${encodeURIComponent(window.location.href)}`);
    }
  }, [userError, router]);

  // Redirect if profile already exists
  useEffect(() => {
    if (existingProfile?.data && returnUrl) {
      router.push(returnUrl);
    } else if (existingProfile?.data) {
      router.push("/portal");
    }
  }, [existingProfile, returnUrl, router]);

  // Redirect if no company ID
  useEffect(() => {
    if (!companyId) {
      router.push("/portal");
    }
  }, [companyId, router]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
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
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    setFormData((prev) => ({
      ...prev,
      skills: prev.skills.filter((skill) => skill !== skillToRemove),
    }));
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

    setResumeFile(file);
    setSubmitError("");
    setParseSuccess(false);
    setIsParsing(true);

    // Parse CV with AI
    try {
      const formDataUpload = new FormData();
      formDataUpload.append("file", file);

      const response = await fetch("/api/portal/cv/parse", {
        method: "POST",
        body: formDataUpload,
      });

      const result = await response.json();

      if (response.ok && result.success && result.data) {
        const parsed = result.data;

        // Map education entries from parsed data
        const parsedEducation: EducationEntry[] = parsed.education?.length > 0
          ? parsed.education.map((edu: Record<string, unknown>) => ({
              institution: (edu.institution as string) || "",
              degree: (edu.degree as string) || "",
              field: (edu.field as string) || "",
              startDate: (edu.startDate as string) || "",
              endDate: (edu.endDate as string) || "",
              grade: (edu.grade as string) || "",
            }))
          : [{ ...emptyEducation }];

        // Map experience entries from parsed data
        const parsedExperience: ExperienceEntry[] = parsed.experience?.length > 0
          ? parsed.experience.map((exp: Record<string, unknown>) => ({
              title: (exp.title as string) || "",
              company: (exp.company as string) || "",
              location: (exp.location as string) || "",
              startDate: (exp.startDate as string) || "",
              endDate: (exp.endDate as string) || "",
              isCurrent: Boolean(exp.isCurrent),
              description: (exp.description as string) || "",
            }))
          : [{ ...emptyExperience }];

        // Update form with parsed data
        setFormData((prev) => ({
          ...prev,
          fullName: parsed.fullName || prev.fullName,
          phone: parsed.phone || prev.phone,
          location: parsed.location || prev.location,
          linkedinUrl: parsed.linkedinUrl || prev.linkedinUrl,
          portfolioUrls: parsed.portfolioUrl
            ? [parsed.portfolioUrl, ...prev.portfolioUrls.filter((u: string) => u && u !== parsed.portfolioUrl)].slice(0, 3)
            : prev.portfolioUrls,
          skills: parsed.skills?.length > 0 ? parsed.skills : prev.skills,
          currentTitle: parsed.currentTitle || prev.currentTitle,
          currentCompany: parsed.currentCompany || prev.currentCompany,
          summary: parsed.summary || prev.summary,
          experienceYears: parsed.experienceYears ? String(parsed.experienceYears) : prev.experienceYears,
          education: parsedEducation,
          experience: parsedExperience,
        }));

        setParseSuccess(true);
      }
    } catch (err) {
      console.error("Failed to parse CV:", err);
      // CV parsing failed but file is still uploaded - continue without auto-fill
    } finally {
      setIsParsing(false);
    }
  };

  // Portfolio URL handlers
  const handlePortfolioChange = (index: number, value: string) => {
    setFormData((prev) => {
      const newUrls = [...prev.portfolioUrls];
      newUrls[index] = value;
      return { ...prev, portfolioUrls: newUrls };
    });
  };

  const addPortfolioUrl = () => {
    if (formData.portfolioUrls.length < 3) {
      setFormData((prev) => ({
        ...prev,
        portfolioUrls: [...prev.portfolioUrls, ""],
      }));
    }
  };

  const removePortfolioUrl = (index: number) => {
    if (formData.portfolioUrls.length > 1) {
      setFormData((prev) => ({
        ...prev,
        portfolioUrls: prev.portfolioUrls.filter((_, i) => i !== index),
      }));
    } else {
      // If only one, just clear it
      setFormData((prev) => ({
        ...prev,
        portfolioUrls: [""],
      }));
    }
  };

  // Education handlers
  const handleEducationChange = (index: number, field: keyof EducationEntry, value: string) => {
    setFormData((prev) => {
      const newEducation = [...prev.education];
      newEducation[index] = { ...newEducation[index], [field]: value };
      return { ...prev, education: newEducation };
    });
  };

  const addEducation = () => {
    setFormData((prev) => ({
      ...prev,
      education: [...prev.education, { ...emptyEducation }],
    }));
  };

  const removeEducation = (index: number) => {
    if (formData.education.length > 1) {
      setFormData((prev) => ({
        ...prev,
        education: prev.education.filter((_, i) => i !== index),
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        education: [{ ...emptyEducation }],
      }));
    }
  };

  // Experience handlers
  const handleExperienceChange = (index: number, field: keyof ExperienceEntry, value: string | boolean) => {
    setFormData((prev) => {
      const newExperience = [...prev.experience];
      newExperience[index] = { ...newExperience[index], [field]: value };
      // If marking as current, clear end date
      if (field === "isCurrent" && value === true) {
        newExperience[index].endDate = "";
      }
      return { ...prev, experience: newExperience };
    });
  };

  const addExperience = () => {
    setFormData((prev) => ({
      ...prev,
      experience: [...prev.experience, { ...emptyExperience }],
    }));
  };

  const removeExperience = (index: number) => {
    if (formData.experience.length > 1) {
      setFormData((prev) => ({
        ...prev,
        experience: prev.experience.filter((_, i) => i !== index),
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        experience: [{ ...emptyExperience }],
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;

    // Validate required education fields (first entry)
    const firstEducation = formData.education[0];
    if (!firstEducation.institution.trim()) {
      setSubmitError("Please enter your educational institution");
      return;
    }
    if (!firstEducation.degree.trim()) {
      setSubmitError("Please enter your degree");
      return;
    }
    if (!firstEducation.field.trim()) {
      setSubmitError("Please enter your field of study");
      return;
    }
    if (!firstEducation.startDate.trim()) {
      setSubmitError("Please enter your education start date");
      return;
    }
    if (!firstEducation.endDate.trim()) {
      setSubmitError("Please enter your education end date");
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");

    try {
      // Update account name if changed
      if (formData.fullName && formData.fullName !== userData?.data?.fullName) {
        await fetch("/api/portal/auth/update-profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fullName: formData.fullName }),
        });
      }

      // Filter out empty portfolio URLs and use first one as primary
      const validPortfolioUrls = formData.portfolioUrls.filter((url) => url.trim());
      const portfolioUrl = validPortfolioUrls[0] || "";

      // Filter out empty education and experience entries
      const validEducation = formData.education.filter(
        (edu) => edu.institution.trim() || edu.degree.trim()
      );
      const validExperience = formData.experience.filter(
        (exp) => exp.title.trim() || exp.company.trim()
      );

      // Create candidate profile
      const profileResponse = await fetch(`/api/portal/candidate-profile/${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          portfolioUrl,
          portfolioUrls: validPortfolioUrls,
          experienceYears: formData.experienceYears ? parseInt(formData.experienceYears) : null,
          education: validEducation,
          experience: validExperience,
        }),
      });

      const profileResult = await profileResponse.json();

      if (!profileResponse.ok) {
        throw new Error(profileResult.error || "Failed to create profile");
      }

      // Upload resume if provided
      if (resumeFile) {
        const formDataUpload = new FormData();
        formDataUpload.append("file", resumeFile);
        formDataUpload.append("fileType", "resume");

        const uploadResponse = await fetch(`/api/portal/candidate-profile/${companyId}/attachments`, {
          method: "POST",
          body: formDataUpload,
        });

        if (!uploadResponse.ok) {
          console.error("Failed to upload resume, but profile was created");
        }
      }

      // Redirect
      if (returnUrl) {
        router.push(returnUrl);
      } else {
        router.push("/portal");
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to create profile");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Loading state
  if (isLoadingCompany || isCheckingProfile || !userData?.data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const company = companyData?.data;
  const user = userData.data;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Link href="/portal" className="flex items-center">
              <img
                src="/SM_Logo.png"
                alt="SecureMax"
                className="h-9 w-auto"
              />
            </Link>

            {/* Page Title - Center */}
            <div className="absolute left-1/2 -translate-x-1/2">
              <span className="text-sm font-medium text-slate-600">Create Profile</span>
            </div>

            {/* Back to Portal */}
            <Link
              href="/portal"
              className="text-sm font-medium text-slate-600 hover:text-primary transition-colors"
            >
              Back to Portal
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 flex-1">
        {/* Company Info */}
        {company && (
          <div className="bg-white rounded-lg border border-[#E5E7EB] p-4 mb-6 flex items-center gap-3">
            {company.logoUrl ? (
              <img
                src={company.logoUrl}
                alt={company.name}
                className="w-12 h-12 rounded-lg object-contain bg-[#F9FAFB]"
              />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-[#F3F4F6] flex items-center justify-center">
                <Building2 className="w-6 h-6 text-[#9CA3AF]" />
              </div>
            )}
            <div>
              <p className="text-sm text-[#6B7280]">Creating profile for</p>
              <p className="font-semibold text-[#1F2937]">{company.name}</p>
            </div>
          </div>
        )}

        <h1 className="text-2xl font-bold text-[#1F2937] mb-2">Complete Your Profile</h1>
        <p className="text-[#6B7280] mb-6">
          Create your candidate profile to apply for jobs at {company?.name || "this company"}.
          Your information will be shared with recruiters when you apply.
        </p>

        {/* Profile Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {submitError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-sm text-red-600">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {submitError}
            </div>
          )}

          {/* Resume Upload - TOP SECTION with AI Parsing */}
          <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
            <div className="flex items-center gap-2 mb-2">
              <h2 className="text-lg font-semibold text-[#1F2937]">Upload Your Resume</h2>
              <div className="flex items-center gap-1 px-2 py-0.5 bg-primary/10 text-primary text-xs font-medium rounded-full">
                <Sparkles className="w-3 h-3" />
                AI-Powered
              </div>
            </div>
            <p className="text-sm text-[#6B7280] mb-4">
              Upload your CV/Resume and we&apos;ll automatically extract your information to fill the form.
            </p>

            {resumeFile ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 bg-[#F9FAFB] rounded-lg border border-[#E5E7EB]">
                  <div className="flex items-center gap-3">
                    <FileText className="w-5 h-5 text-primary" />
                    <div>
                      <p className="text-sm font-medium text-[#1F2937]">{resumeFile.name}</p>
                      <p className="text-xs text-[#6B7280]">
                        {(resumeFile.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setResumeFile(null);
                      setParseSuccess(false);
                    }}
                    className="p-1 hover:bg-[#E5E7EB] rounded transition-colors"
                  >
                    <X className="w-4 h-4 text-[#6B7280]" />
                  </button>
                </div>

                {/* Parsing Status */}
                {isParsing && (
                  <div className="flex items-center gap-2 p-3 bg-blue-50 border border-blue-100 rounded-lg text-sm text-blue-700">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analyzing your resume with AI...</span>
                  </div>
                )}

                {parseSuccess && !isParsing && (
                  <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-100 rounded-lg text-sm text-green-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Resume analyzed! Form fields have been auto-filled. Please review and update as needed.</span>
                  </div>
                )}
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-[#E5E7EB] rounded-lg cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-colors">
                <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-3">
                  <Upload className="w-6 h-6 text-primary" />
                </div>
                <span className="text-sm text-[#374151] font-medium">Click to upload your CV/Resume</span>
                <span className="text-xs text-[#6B7280] mt-1">PDF or Word document (max 10MB)</span>
                <span className="text-xs text-primary mt-2">We&apos;ll auto-fill your profile information</span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Basic Info */}
          <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
            <h2 className="text-lg font-semibold text-[#1F2937] mb-4">Basic Information</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Full Name - Editable */}
              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                  <input
                    type="text"
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleInputChange}
                    placeholder="Your full name"
                    className="w-full h-11 pl-10 pr-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                  />
                </div>
                <p className="text-xs text-[#6B7280] mt-1">This will also update your account name</p>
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
              {/* Current Title */}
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

              {/* Current Company */}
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

              {/* Experience Years */}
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

              {/* LinkedIn */}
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

              {/* Portfolio URLs - Multiple */}
              <div className="md:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-[#374151]">
                    Portfolio / Websites
                  </label>
                  {formData.portfolioUrls.length < 3 && (
                    <button
                      type="button"
                      onClick={addPortfolioUrl}
                      className="text-xs text-primary hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      Add another
                    </button>
                  )}
                </div>
                <p className="text-xs text-[#6B7280] mb-2">Add up to 3 portfolio or website links</p>
                <div className="space-y-2">
                  {formData.portfolioUrls.map((url, index) => (
                    <div key={index} className="relative flex items-center gap-2">
                      <div className="relative flex-1">
                        <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                        <input
                          type="url"
                          value={url}
                          onChange={(e) => handlePortfolioChange(index, e.target.value)}
                          placeholder={index === 0 ? "https://yourportfolio.com" : "https://github.com/yourprofile"}
                          className="w-full h-11 pl-10 pr-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                        />
                      </div>
                      {(formData.portfolioUrls.length > 1 || url) && (
                        <button
                          type="button"
                          onClick={() => removePortfolioUrl(index)}
                          className="p-2 text-[#9CA3AF] hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                          title="Remove"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Work Experience */}
          <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-[#6B7280]" />
                <h2 className="text-lg font-semibold text-[#1F2937]">Work Experience</h2>
              </div>
              <button
                type="button"
                onClick={addExperience}
                className="text-sm text-primary hover:underline flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                Add Experience
              </button>
            </div>

            <div className="space-y-6">
              {formData.experience.map((exp, index) => (
                <div key={index} className="relative border border-[#E5E7EB] rounded-lg p-4">
                  {formData.experience.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeExperience(index)}
                      className="absolute top-3 right-3 p-1.5 text-[#9CA3AF] hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                      title="Remove"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Job Title */}
                    <div>
                      <label className="block text-sm font-medium text-[#374151] mb-1">
                        Job Title
                      </label>
                      <input
                        type="text"
                        value={exp.title}
                        onChange={(e) => handleExperienceChange(index, "title", e.target.value)}
                        placeholder="e.g. Software Engineer"
                        className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                      />
                    </div>

                    {/* Company */}
                    <div>
                      <label className="block text-sm font-medium text-[#374151] mb-1">
                        Company
                      </label>
                      <input
                        type="text"
                        value={exp.company}
                        onChange={(e) => handleExperienceChange(index, "company", e.target.value)}
                        placeholder="e.g. Tech Corp"
                        className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                      />
                    </div>

                    {/* Location */}
                    <div>
                      <label className="block text-sm font-medium text-[#374151] mb-1">
                        Location
                      </label>
                      <input
                        type="text"
                        value={exp.location}
                        onChange={(e) => handleExperienceChange(index, "location", e.target.value)}
                        placeholder="e.g. Riyadh, Saudi Arabia"
                        className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                      />
                    </div>

                    {/* Current Job Checkbox */}
                    <div className="flex items-center gap-2 pt-6">
                      <input
                        type="checkbox"
                        id={`current-job-${index}`}
                        checked={exp.isCurrent}
                        onChange={(e) => handleExperienceChange(index, "isCurrent", e.target.checked)}
                        className="w-4 h-4 rounded border-[#E5E7EB] text-primary focus:ring-primary"
                      />
                      <label htmlFor={`current-job-${index}`} className="text-sm text-[#374151]">
                        I currently work here
                      </label>
                    </div>

                    {/* Start Date */}
                    <div>
                      <label className="block text-sm font-medium text-[#374151] mb-1">
                        Start Date
                      </label>
                      <div className="relative">
                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                        <input
                          type="text"
                          value={exp.startDate}
                          onChange={(e) => handleExperienceChange(index, "startDate", e.target.value)}
                          placeholder="e.g. Jan 2020"
                          className="w-full h-10 pl-10 pr-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                        />
                      </div>
                    </div>

                    {/* End Date */}
                    <div>
                      <label className="block text-sm font-medium text-[#374151] mb-1">
                        End Date
                      </label>
                      <div className="relative">
                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                        <input
                          type="text"
                          value={exp.isCurrent ? "Present" : exp.endDate}
                          onChange={(e) => handleExperienceChange(index, "endDate", e.target.value)}
                          placeholder={exp.isCurrent ? "Present" : "e.g. Dec 2023"}
                          disabled={exp.isCurrent}
                          className={clsx(
                            "w-full h-10 pl-10 pr-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none",
                            exp.isCurrent && "bg-[#F9FAFB] text-[#9CA3AF]"
                          )}
                        />
                      </div>
                    </div>

                    {/* Description */}
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-[#374151] mb-1">
                        Description
                      </label>
                      <textarea
                        value={exp.description}
                        onChange={(e) => handleExperienceChange(index, "description", e.target.value)}
                        rows={3}
                        placeholder="Describe your responsibilities and achievements..."
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Education */}
          <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[#6B7280]" />
                <h2 className="text-lg font-semibold text-[#1F2937]">Education</h2>
                <span className="text-xs text-red-500 font-medium">*Required</span>
              </div>
              <button
                type="button"
                onClick={addEducation}
                className="text-sm text-primary hover:underline flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                Add Education
              </button>
            </div>
            <p className="text-xs text-[#6B7280] mb-4">At least one education entry is required</p>

            <div className="space-y-6">
              {formData.education.map((edu, index) => (
                <div key={index} className="relative border border-[#E5E7EB] rounded-lg p-4">
                  {index === 0 && (
                    <span className="absolute -top-2.5 left-3 px-2 bg-white text-xs text-primary font-medium">
                      Primary Education
                    </span>
                  )}
                  {formData.education.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeEducation(index)}
                      className="absolute top-3 right-3 p-1.5 text-[#9CA3AF] hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                      title="Remove"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Institution */}
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-[#374151] mb-1">
                        Institution {index === 0 && <span className="text-red-500">*</span>}
                      </label>
                      <input
                        type="text"
                        value={edu.institution}
                        onChange={(e) => handleEducationChange(index, "institution", e.target.value)}
                        placeholder="e.g. King Saud University"
                        className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                      />
                    </div>

                    {/* Degree */}
                    <div>
                      <label className="block text-sm font-medium text-[#374151] mb-1">
                        Degree {index === 0 && <span className="text-red-500">*</span>}
                      </label>
                      <input
                        type="text"
                        value={edu.degree}
                        onChange={(e) => handleEducationChange(index, "degree", e.target.value)}
                        placeholder="e.g. Bachelor of Science"
                        className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                      />
                    </div>

                    {/* Field of Study */}
                    <div>
                      <label className="block text-sm font-medium text-[#374151] mb-1">
                        Field of Study {index === 0 && <span className="text-red-500">*</span>}
                      </label>
                      <input
                        type="text"
                        value={edu.field}
                        onChange={(e) => handleEducationChange(index, "field", e.target.value)}
                        placeholder="e.g. Computer Science"
                        className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                      />
                    </div>

                    {/* Start Date */}
                    <div>
                      <label className="block text-sm font-medium text-[#374151] mb-1">
                        Start Date {index === 0 && <span className="text-red-500">*</span>}
                      </label>
                      <div className="relative">
                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                        <input
                          type="text"
                          value={edu.startDate}
                          onChange={(e) => handleEducationChange(index, "startDate", e.target.value)}
                          placeholder="e.g. Sep 2016"
                          className="w-full h-10 pl-10 pr-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                        />
                      </div>
                    </div>

                    {/* End Date */}
                    <div>
                      <label className="block text-sm font-medium text-[#374151] mb-1">
                        End Date {index === 0 && <span className="text-red-500">*</span>}
                      </label>
                      <div className="relative">
                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                        <input
                          type="text"
                          value={edu.endDate}
                          onChange={(e) => handleEducationChange(index, "endDate", e.target.value)}
                          placeholder="e.g. Jun 2020"
                          className="w-full h-10 pl-10 pr-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                        />
                      </div>
                    </div>

                    {/* Grade */}
                    <div>
                      <label className="block text-sm font-medium text-[#374151] mb-1">
                        Grade / GPA <span className="text-[#9CA3AF] text-xs font-normal">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        value={edu.grade}
                        onChange={(e) => handleEducationChange(index, "grade", e.target.value)}
                        placeholder="e.g. 3.8 / 4.0"
                        className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Skills */}
          <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
            <h2 className="text-lg font-semibold text-[#1F2937] mb-4">Skills</h2>

            {/* Selected Skills */}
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

            {/* Skill Input */}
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

            {/* Skill Suggestions */}
            <div className="flex flex-wrap gap-2">
              <span className="text-xs text-[#6B7280]">Suggestions:</span>
              {skillSuggestions
                .filter((s) => !formData.skills.includes(s))
                .slice(0, 8)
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

          {/* Submit Button */}
          <div className="flex justify-end gap-3">
            <Link
              href="/portal"
              className="px-6 py-3 text-slate-700 font-medium rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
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
                  Creating Profile...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Create Profile & Continue
                </>
              )}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

function CreateCandidateProfileFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
    </div>
  );
}

export default function CreateCandidateProfilePage() {
  return (
    <Suspense fallback={<CreateCandidateProfileFallback />}>
      <CreateCandidateProfileForm />
    </Suspense>
  );
}
