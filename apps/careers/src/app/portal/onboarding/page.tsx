"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import {
  User,
  Phone,
  MapPin,
  Briefcase,
  Building2,
  FileText,
  Upload,
  Loader2,
  CheckCircle,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  X,
  Sparkles,
  GraduationCap,
  Plus,
  Calendar,
  Trash2,
  AlertTriangle,
  FileSearch,
} from "lucide-react";
import { clsx } from "clsx";

const steps = [
  { id: 1, name: "Upload CV", icon: FileText },
  { id: 2, name: "Basic Info", icon: User },
  { id: 3, name: "Experience", icon: Briefcase },
  { id: 4, name: "Education", icon: GraduationCap },
  { id: 5, name: "Skills", icon: Sparkles },
];

interface Experience {
  id?: string;
  title: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  description: string;
}

interface Education {
  id?: string;
  institution: string;
  degree: string;
  field: string;
  startDate: string;
  endDate: string;
  grade: string;
}

export default function OnboardingPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: userData, isLoading: isLoadingUser, error, mutate } = useSWR(
    "/api/portal/auth/me"
  );

  const [currentStep, setCurrentStep] = useState(1);
  const [isUploadingCV, setIsUploadingCV] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [skillInput, setSkillInput] = useState("");

  const [formData, setFormData] = useState({
    phone: "",
    location: "",
    currentTitle: "",
    currentCompany: "",
    summary: "",
    skills: [] as string[],
  });

  const [experiences, setExperiences] = useState<Experience[]>([]);
  const [educations, setEducations] = useState<Education[]>([]);

  const [cvUploaded, setCvUploaded] = useState(false);
  const [cvFileName, setCvFileName] = useState<string | null>(null);

  // CV Validation states
  type CVValidationStatus = 'idle' | 'validating' | 'valid' | 'invalid';
  const [cvValidationStatus, setCvValidationStatus] = useState<CVValidationStatus>('idle');
  const [cvValidationError, setCvValidationError] = useState<string | null>(null);

  // Redirect if not logged in
  useEffect(() => {
    if (!isLoadingUser && error) {
      router.push("/portal/login");
    }
  }, [isLoadingUser, error, router]);

  // Fetch education and experience data
  useEffect(() => {
    const fetchProfileData = async () => {
      try {
        const res = await fetch("/api/portal/my-profile");
        if (res.ok) {
          const data = await res.json();
          if (data.data) {
            // Set experiences
            if (data.data.experience && data.data.experience.length > 0) {
              setExperiences(
                data.data.experience.map((exp: {
                  id: string;
                  title: string;
                  company: string;
                  location: string | null;
                  startDate: string | null;
                  endDate: string | null;
                  isCurrent: boolean;
                  description: string | null;
                }) => ({
                  id: exp.id,
                  title: exp.title || "",
                  company: exp.company || "",
                  location: exp.location || "",
                  startDate: exp.startDate ? exp.startDate.split("T")[0] : "",
                  endDate: exp.endDate ? exp.endDate.split("T")[0] : "",
                  isCurrent: exp.isCurrent || false,
                  description: exp.description || "",
                }))
              );
            }
            // Set educations
            if (data.data.education && data.data.education.length > 0) {
              setEducations(
                data.data.education.map((edu: {
                  id: string;
                  institution: string;
                  degree: string | null;
                  field: string | null;
                  startDate: string | null;
                  endDate: string | null;
                  grade: string | null;
                }) => ({
                  id: edu.id,
                  institution: edu.institution || "",
                  degree: edu.degree || "",
                  field: edu.field || "",
                  startDate: edu.startDate ? edu.startDate.split("T")[0] : "",
                  endDate: edu.endDate ? edu.endDate.split("T")[0] : "",
                  grade: edu.grade || "",
                }))
              );
            }
          }
        }
      } catch (err) {
        console.error("Failed to fetch profile data:", err);
      }
    };
    fetchProfileData();
  }, []);

  // Check if user already has a profile set up
  useEffect(() => {
    if (userData?.data) {
      // Pre-fill form with existing data
      setFormData((prev) => ({
        ...prev,
        phone: userData.data.phone || "",
        location: userData.data.location || "",
        currentTitle: userData.data.currentTitle || "",
        currentCompany: userData.data.currentCompany || "",
        summary: userData.data.summary || "",
        skills: userData.data.skills || [],
      }));

      if (userData.data.resumeUrl) {
        setCvUploaded(true);
      }
    }
  }, [userData]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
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

  // Experience handlers
  const handleAddExperience = () => {
    setExperiences([
      ...experiences,
      {
        title: "",
        company: "",
        location: "",
        startDate: "",
        endDate: "",
        isCurrent: false,
        description: "",
      },
    ]);
  };

  const handleExperienceChange = (index: number, field: keyof Experience, value: string | boolean) => {
    const updated = [...experiences];
    updated[index] = { ...updated[index], [field]: value };
    if (field === "isCurrent" && value === true) {
      updated[index].endDate = "";
    }
    setExperiences(updated);
  };

  const handleRemoveExperience = (index: number) => {
    setExperiences(experiences.filter((_, i) => i !== index));
  };

  // Education handlers
  const handleAddEducation = () => {
    setEducations([
      ...educations,
      {
        institution: "",
        degree: "",
        field: "",
        startDate: "",
        endDate: "",
        grade: "",
      },
    ]);
  };

  const handleEducationChange = (index: number, field: keyof Education, value: string) => {
    const updated = [...educations];
    updated[index] = { ...updated[index], [field]: value };
    setEducations(updated);
  };

  const handleRemoveEducation = (index: number) => {
    setEducations(educations.filter((_, i) => i !== index));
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
      setUploadMessage({ type: "error", text: "Please upload a PDF, DOC, or DOCX file." });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadMessage({ type: "error", text: "File size must be less than 10MB." });
      return;
    }

    // Set file name and start validation
    setCvFileName(file.name);
    setCvValidationStatus('validating');
    setCvValidationError(null);
    setUploadMessage(null);

    try {
      // Step 1: Fast CV validation
      const validationFormData = new FormData();
      validationFormData.append("cv", file);

      const validationResponse = await fetch("/api/careers/cv/validate", {
        method: "POST",
        body: validationFormData,
      });

      const validationResult = await validationResponse.json();

      if (!validationResponse.ok || !validationResult.success) {
        setCvValidationStatus('invalid');
        setCvValidationError(validationResult.error || "This doesn't appear to be a valid CV/resume.");
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
        return;
      }

      // Validation passed, now upload and parse
      setCvValidationStatus('valid');
      setIsUploadingCV(true);

      const formDataUpload = new FormData();
      formDataUpload.append("file", file);

      const response = await fetch("/api/portal/my-profile/cv", {
        method: "POST",
        body: formDataUpload,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to upload CV");
      }

      setCvUploaded(true);
      setUploadMessage({ type: "success", text: "CV uploaded! Your profile has been auto-filled." });

      // Refetch user data to get the auto-filled profile
      mutate();

      // Also refetch profile data for education/experience
      const profileRes = await fetch("/api/portal/my-profile");
      if (profileRes.ok) {
        const profileData = await profileRes.json();
        if (profileData.data) {
          // Update experiences from CV parsing
          if (profileData.data.experience && profileData.data.experience.length > 0) {
            setExperiences(
              profileData.data.experience.map((exp: {
                id: string;
                title: string;
                company: string;
                location: string | null;
                startDate: string | null;
                endDate: string | null;
                isCurrent: boolean;
                description: string | null;
              }) => ({
                id: exp.id,
                title: exp.title || "",
                company: exp.company || "",
                location: exp.location || "",
                startDate: exp.startDate ? exp.startDate.split("T")[0] : "",
                endDate: exp.endDate ? exp.endDate.split("T")[0] : "",
                isCurrent: exp.isCurrent || false,
                description: exp.description || "",
              }))
            );
          }
          // Update educations from CV parsing
          if (profileData.data.education && profileData.data.education.length > 0) {
            setEducations(
              profileData.data.education.map((edu: {
                id: string;
                institution: string;
                degree: string | null;
                field: string | null;
                startDate: string | null;
                endDate: string | null;
                grade: string | null;
              }) => ({
                id: edu.id,
                institution: edu.institution || "",
                degree: edu.degree || "",
                field: edu.field || "",
                startDate: edu.startDate ? edu.startDate.split("T")[0] : "",
                endDate: edu.endDate ? edu.endDate.split("T")[0] : "",
                grade: edu.grade || "",
              }))
            );
          }
        }
      }

      // Auto-advance to next step after short delay
      setTimeout(() => {
        setCurrentStep(2);
      }, 1500);
    } catch (err) {
      setCvValidationStatus('idle');
      setCvFileName(null);
      setUploadMessage({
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

  // Helper to reset CV selection
  const handleRemoveCV = () => {
    setCvFileName(null);
    setCvValidationStatus('idle');
    setCvValidationError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);

    try {
      // Save basic profile info
      const profileResponse = await fetch("/api/portal/my-profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (!profileResponse.ok) {
        const result = await profileResponse.json();
        throw new Error(result.error || "Failed to save profile");
      }

      // Save experiences (delete all and recreate)
      for (const exp of experiences) {
        if (exp.id) {
          // Update existing
          await fetch(`/api/portal/my-profile/experience`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: exp.id,
              title: exp.title,
              company: exp.company,
              location: exp.location || null,
              startDate: exp.startDate || null,
              endDate: exp.isCurrent ? null : exp.endDate || null,
              isCurrent: exp.isCurrent,
              description: exp.description || null,
            }),
          });
        } else if (exp.title && exp.company) {
          // Create new
          await fetch(`/api/portal/my-profile/experience`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: exp.title,
              company: exp.company,
              location: exp.location || null,
              startDate: exp.startDate || null,
              endDate: exp.isCurrent ? null : exp.endDate || null,
              isCurrent: exp.isCurrent,
              description: exp.description || null,
            }),
          });
        }
      }

      // Save educations
      for (const edu of educations) {
        if (edu.id) {
          // Update existing
          await fetch(`/api/portal/my-profile/education`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: edu.id,
              institution: edu.institution,
              degree: edu.degree || null,
              field: edu.field || null,
              startDate: edu.startDate || null,
              endDate: edu.endDate || null,
              grade: edu.grade || null,
            }),
          });
        } else if (edu.institution) {
          // Create new
          await fetch(`/api/portal/my-profile/education`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              institution: edu.institution,
              degree: edu.degree || null,
              field: edu.field || null,
              startDate: edu.startDate || null,
              endDate: edu.endDate || null,
              grade: edu.grade || null,
            }),
          });
        }
      }

      // Mark onboarding as complete and redirect to portal
      router.push("/portal");
    } catch (err) {
      console.error("Failed to save profile:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSkip = () => {
    router.push("/portal");
  };

  const handleNext = () => {
    if (currentStep < steps.length) {
      setCurrentStep(currentStep + 1);
    } else {
      handleSaveProfile();
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  if (isLoadingUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <Link href="/" className="inline-flex items-center">
              <img src="/SM_Logo.png" alt="SecureMax" className="h-9 w-auto" />
            </Link>
            <button
              onClick={handleSkip}
              className="text-sm text-slate-500 hover:text-slate-700"
            >
              Skip for now
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Welcome Message */}
        <div className="text-center mb-10">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">
            Welcome, {userData?.data?.fullName?.split(" ")[0] || "there"}!
          </h1>
          <p className="text-slate-600">
            Let&apos;s set up your profile to help you find the perfect opportunity.
          </p>
        </div>

        {/* Progress Steps */}
        <div className="mb-10 overflow-x-auto">
          <div className="flex items-center justify-center min-w-max">
            {steps.map((step, idx) => (
              <div key={step.id} className="flex items-center">
                <div className="flex flex-col items-center">
                  <div
                    className={clsx(
                      "w-10 h-10 rounded-full flex items-center justify-center transition-all",
                      currentStep > step.id
                        ? "bg-green-500 text-white"
                        : currentStep === step.id
                        ? "bg-primary text-white"
                        : "bg-slate-200 text-slate-400"
                    )}
                  >
                    {currentStep > step.id ? (
                      <CheckCircle className="w-5 h-5" />
                    ) : (
                      <step.icon className="w-5 h-5" />
                    )}
                  </div>
                  <span
                    className={clsx(
                      "text-xs mt-2 whitespace-nowrap",
                      currentStep >= step.id ? "text-slate-900" : "text-slate-400"
                    )}
                  >
                    {step.name}
                  </span>
                </div>
                {idx < steps.length - 1 && (
                  <div
                    className={clsx(
                      "w-12 sm:w-16 h-0.5 mx-1 sm:mx-2 mt-[-20px]",
                      currentStep > step.id ? "bg-green-500" : "bg-slate-200"
                    )}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Step Content */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {/* Step 1: Upload CV */}
          {currentStep === 1 && (
            <div className="p-8">
              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <FileText className="w-8 h-8 text-primary" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 mb-2">Upload your CV</h2>
                <p className="text-slate-600">
                  We&apos;ll automatically extract your information to save you time.
                </p>
              </div>

              {uploadMessage && (
                <div
                  className={clsx(
                    "mb-6 p-4 rounded-lg flex items-center gap-3 text-sm",
                    uploadMessage.type === "success"
                      ? "bg-green-50 border border-green-200 text-green-700"
                      : "bg-red-50 border border-red-200 text-red-700"
                  )}
                >
                  {uploadMessage.type === "success" ? (
                    <CheckCircle className="w-5 h-5 flex-shrink-0" />
                  ) : null}
                  {uploadMessage.text}
                </div>
              )}

              {cvUploaded && !isUploadingCV ? (
                <div className="flex items-center justify-between p-4 bg-green-50 border border-green-200 rounded-lg mb-6">
                  <div className="flex items-center gap-3">
                    <CheckCircle className="w-8 h-8 text-green-600" />
                    <div>
                      <p className="font-medium text-green-900">CV Uploaded!</p>
                      <p className="text-sm text-green-700">Your profile has been auto-filled</p>
                    </div>
                  </div>
                  <label className="cursor-pointer px-4 py-2 text-sm font-medium text-green-700 hover:bg-green-100 rounded-lg transition-colors">
                    Replace
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx"
                      onChange={handleCVUpload}
                      className="hidden"
                      disabled={isUploadingCV}
                    />
                  </label>
                </div>
              ) : cvFileName && (cvValidationStatus === 'validating' || cvValidationStatus === 'valid' || cvValidationStatus === 'invalid') ? (
                /* Show validation/upload progress */
                <div className={clsx(
                  "rounded-xl border overflow-hidden mb-6",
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
                        {cvValidationStatus === 'valid' && isUploadingCV && "Parsing CV and extracting data..."}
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
              ) : (
                <div className="border-2 border-dashed border-slate-200 rounded-xl p-8 text-center hover:border-primary/50 transition-colors">
                  <Upload className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                  <p className="text-slate-600 mb-4">
                    Drag and drop your CV here, or click to browse
                  </p>
                  <label className="cursor-pointer inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-medium rounded-lg hover:bg-primary-hover transition-colors">
                    <Upload className="w-4 h-4" />
                    Choose File
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx"
                      onChange={handleCVUpload}
                      className="hidden"
                    />
                  </label>
                  <p className="text-xs text-slate-400 mt-3">PDF, DOC, or DOCX (max 10MB)</p>
                </div>
              )}
            </div>
          )}

          {/* Step 2: Basic Information */}
          {currentStep === 2 && (
            <div className="p-8">
              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <User className="w-8 h-8 text-primary" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 mb-2">Tell us about yourself</h2>
                <p className="text-slate-600">
                  This helps recruiters understand your background.
                </p>
              </div>

              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Phone Number
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        type="tel"
                        name="phone"
                        value={formData.phone}
                        onChange={handleInputChange}
                        placeholder="+966 XX XXX XXXX"
                        className="w-full h-12 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Location
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        type="text"
                        name="location"
                        value={formData.location}
                        onChange={handleInputChange}
                        placeholder="City, Country"
                        className="w-full h-12 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Current Job Title
                    </label>
                    <div className="relative">
                      <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        type="text"
                        name="currentTitle"
                        value={formData.currentTitle}
                        onChange={handleInputChange}
                        placeholder="e.g. Software Engineer"
                        className="w-full h-12 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Current Company
                    </label>
                    <div className="relative">
                      <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        type="text"
                        name="currentCompany"
                        value={formData.currentCompany}
                        onChange={handleInputChange}
                        placeholder="Company name"
                        className="w-full h-12 pl-11 pr-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Professional Summary
                  </label>
                  <textarea
                    name="summary"
                    value={formData.summary}
                    onChange={handleInputChange}
                    rows={4}
                    placeholder="Tell us about your experience and what you're looking for..."
                    className="w-full px-4 py-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all resize-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Work Experience */}
          {currentStep === 3 && (
            <div className="p-8">
              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Briefcase className="w-8 h-8 text-primary" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 mb-2">Work Experience</h2>
                <p className="text-slate-600">
                  Add your work history to show recruiters your experience.
                </p>
              </div>

              <div className="space-y-6">
                {experiences.length === 0 ? (
                  <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-200">
                    <Briefcase className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                    <p className="text-slate-500 mb-4">No work experience added yet</p>
                    <button
                      onClick={handleAddExperience}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white font-medium rounded-lg hover:bg-primary-hover transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      Add Experience
                    </button>
                  </div>
                ) : (
                  <>
                    {experiences.map((exp, index) => (
                      <div key={index} className="p-5 bg-slate-50 rounded-lg border border-slate-200">
                        <div className="flex items-start justify-between mb-4">
                          <h3 className="font-medium text-slate-900">Experience {index + 1}</h3>
                          <button
                            onClick={() => handleRemoveExperience(index)}
                            className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                              Job Title *
                            </label>
                            <input
                              type="text"
                              value={exp.title}
                              onChange={(e) => handleExperienceChange(index, "title", e.target.value)}
                              placeholder="e.g. Software Engineer"
                              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                              Company *
                            </label>
                            <input
                              type="text"
                              value={exp.company}
                              onChange={(e) => handleExperienceChange(index, "company", e.target.value)}
                              placeholder="Company name"
                              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                              Location
                            </label>
                            <input
                              type="text"
                              value={exp.location}
                              onChange={(e) => handleExperienceChange(index, "location", e.target.value)}
                              placeholder="City, Country"
                              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                            />
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="flex-1">
                              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                                Start Date
                              </label>
                              <div className="relative">
                                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <input
                                  type="date"
                                  value={exp.startDate}
                                  onChange={(e) => handleExperienceChange(index, "startDate", e.target.value)}
                                  className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                                />
                              </div>
                            </div>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                              End Date
                            </label>
                            <div className="relative">
                              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                              <input
                                type="date"
                                value={exp.endDate}
                                onChange={(e) => handleExperienceChange(index, "endDate", e.target.value)}
                                disabled={exp.isCurrent}
                                className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none disabled:bg-slate-100 disabled:cursor-not-allowed"
                              />
                            </div>
                          </div>
                          <div className="flex items-center">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={exp.isCurrent}
                                onChange={(e) => handleExperienceChange(index, "isCurrent", e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary/20"
                              />
                              <span className="text-sm text-slate-700">I currently work here</span>
                            </label>
                          </div>
                        </div>

                        <div className="mt-4">
                          <label className="block text-sm font-medium text-slate-700 mb-1.5">
                            Description
                          </label>
                          <textarea
                            value={exp.description}
                            onChange={(e) => handleExperienceChange(index, "description", e.target.value)}
                            rows={3}
                            placeholder="Describe your responsibilities and achievements..."
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none resize-none"
                          />
                        </div>
                      </div>
                    ))}

                    <button
                      onClick={handleAddExperience}
                      className="w-full py-3 border-2 border-dashed border-slate-200 rounded-lg text-slate-500 hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      Add Another Experience
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Step 4: Education */}
          {currentStep === 4 && (
            <div className="p-8">
              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <GraduationCap className="w-8 h-8 text-primary" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 mb-2">Education</h2>
                <p className="text-slate-600">
                  Add your educational background.
                </p>
              </div>

              <div className="space-y-6">
                {educations.length === 0 ? (
                  <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-200">
                    <GraduationCap className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                    <p className="text-slate-500 mb-4">No education added yet</p>
                    <button
                      onClick={handleAddEducation}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white font-medium rounded-lg hover:bg-primary-hover transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      Add Education
                    </button>
                  </div>
                ) : (
                  <>
                    {educations.map((edu, index) => (
                      <div key={index} className="p-5 bg-slate-50 rounded-lg border border-slate-200">
                        <div className="flex items-start justify-between mb-4">
                          <h3 className="font-medium text-slate-900">Education {index + 1}</h3>
                          <button
                            onClick={() => handleRemoveEducation(index)}
                            className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="md:col-span-2">
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                              Institution *
                            </label>
                            <input
                              type="text"
                              value={edu.institution}
                              onChange={(e) => handleEducationChange(index, "institution", e.target.value)}
                              placeholder="University or school name"
                              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                              Degree
                            </label>
                            <input
                              type="text"
                              value={edu.degree}
                              onChange={(e) => handleEducationChange(index, "degree", e.target.value)}
                              placeholder="e.g. Bachelor's, Master's"
                              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                              Field of Study
                            </label>
                            <input
                              type="text"
                              value={edu.field}
                              onChange={(e) => handleEducationChange(index, "field", e.target.value)}
                              placeholder="e.g. Computer Science"
                              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                              Start Date
                            </label>
                            <div className="relative">
                              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                              <input
                                type="date"
                                value={edu.startDate}
                                onChange={(e) => handleEducationChange(index, "startDate", e.target.value)}
                                className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                              End Date
                            </label>
                            <div className="relative">
                              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                              <input
                                type="date"
                                value={edu.endDate}
                                onChange={(e) => handleEducationChange(index, "endDate", e.target.value)}
                                className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                              Grade / GPA
                            </label>
                            <input
                              type="text"
                              value={edu.grade}
                              onChange={(e) => handleEducationChange(index, "grade", e.target.value)}
                              placeholder="e.g. 3.8/4.0"
                              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    ))}

                    <button
                      onClick={handleAddEducation}
                      className="w-full py-3 border-2 border-dashed border-slate-200 rounded-lg text-slate-500 hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      Add Another Education
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Step 5: Skills */}
          {currentStep === 5 && (
            <div className="p-8">
              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Sparkles className="w-8 h-8 text-primary" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 mb-2">Add your skills</h2>
                <p className="text-slate-600">
                  Help us match you with the right opportunities.
                </p>
              </div>

              <div className="flex gap-2 mb-6">
                <input
                  type="text"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && (e.preventDefault(), handleAddSkill())}
                  placeholder="Type a skill and press Enter..."
                  className="flex-1 h-12 px-4 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                />
                <button
                  onClick={handleAddSkill}
                  className="px-6 h-12 bg-primary text-white font-medium rounded-lg hover:bg-primary-hover transition-colors"
                >
                  Add
                </button>
              </div>

              <div className="min-h-[120px] p-4 bg-slate-50 rounded-lg border border-slate-200">
                {formData.skills.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {formData.skills.map((skill, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-full text-sm"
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
                  </div>
                ) : (
                  <p className="text-sm text-slate-400 text-center py-8">
                    No skills added yet. Add skills like &quot;Python&quot;, &quot;Project Management&quot;, &quot;Data Analysis&quot;, etc.
                  </p>
                )}
              </div>

              {/* Suggested skills */}
              <div className="mt-6">
                <p className="text-sm font-medium text-slate-700 mb-3">Popular skills:</p>
                <div className="flex flex-wrap gap-2">
                  {["JavaScript", "Python", "Project Management", "Data Analysis", "Communication", "Leadership", "React", "SQL"]
                    .filter((s) => !formData.skills.includes(s))
                    .slice(0, 6)
                    .map((skill) => (
                      <button
                        key={skill}
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            skills: [...prev.skills, skill],
                          }))
                        }
                        className="px-3 py-1.5 text-sm text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"
                      >
                        + {skill}
                      </button>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* Navigation */}
          <div className="px-8 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <div>
              {currentStep > 1 && (
                <button
                  onClick={handleBack}
                  className="inline-flex items-center gap-2 px-4 py-2 text-slate-600 hover:text-slate-900 font-medium"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleSkip}
                className="px-4 py-2 text-slate-500 hover:text-slate-700 text-sm"
              >
                Skip
              </button>
              <button
                onClick={handleNext}
                disabled={isSaving}
                className={clsx(
                  "inline-flex items-center gap-2 px-6 py-2.5 bg-primary text-white font-medium rounded-lg transition-colors",
                  isSaving ? "opacity-70 cursor-not-allowed" : "hover:bg-primary-hover"
                )}
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : currentStep === steps.length ? (
                  <>
                    Complete Setup
                    <CheckCircle className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    Continue
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Footer note */}
        <p className="text-center text-sm text-slate-500 mt-6">
          You can always update your profile later in your account settings.
        </p>
      </div>
    </div>
  );
}
