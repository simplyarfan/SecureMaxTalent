"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Save,
  Send,
  Plus,
  X,
  Briefcase,
  MapPin,
  DollarSign,
  Building2,
  FileText,
  Gift,
  Loader2,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Target,
  Star,
  Rocket,
} from "lucide-react";
import { clsx } from "clsx";
import { useUser } from "@/contexts/UserContext";

const employmentTypes = [
  { value: "FULL_TIME", label: "Full Time" },
  { value: "PART_TIME", label: "Part Time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "TEMPORARY", label: "Temporary" },
];

const departments = [
  "Engineering",
  "Sales",
  "Marketing",
  "Design",
  "Operations",
  "HR",
  "Finance",
  "Product",
  "Customer Support",
  "Legal",
];

const currencies = ["USD", "EUR", "GBP", "CAD", "AUD", "SAR"];

interface ParsedJobData {
  title: string;
  enhancedDescription: string;
  requirements: string[];
  requiredSkills: string[];
  preferredSkills: string[];
  benefits: string[];
  department: string;
  employmentType: string;
  location?: string;
  salaryMin?: number;
  salaryMax?: number;
  fileName?: string;
}

export default function NewJobPage() {
  const router = useRouter();
  const { isHiringManager } = useUser();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitAction, setSubmitAction] = useState<"draft" | "approval" | "publish" | null>(null);

  // File upload states
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [parseStatus, setParseStatus] = useState<"idle" | "success" | "error">("idle");
  const [parseMessage, setParseMessage] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    location: "",
    employmentType: "FULL_TIME",
    department: "",
    salaryMin: "",
    salaryMax: "",
    salaryCurrency: "USD",
    requirements: [] as string[],
    requiredSkills: [] as string[],
    preferredSkills: [] as string[],
    benefits: [] as string[],
  });

  const [newRequirement, setNewRequirement] = useState("");
  const [newRequiredSkill, setNewRequiredSkill] = useState("");
  const [newPreferredSkill, setNewPreferredSkill] = useState("");
  const [newBenefit, setNewBenefit] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Handle file upload and AI parsing
  const handleFileUpload = useCallback(async (file: File) => {
    setIsParsingFile(true);
    setParseStatus("idle");
    setParseMessage("");
    setUploadedFileName(file.name);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("/api/jobs/parse-description", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (data.success) {
        const parsed: ParsedJobData = data.data;

        // Auto-fill form fields with parsed data
        setFormData((prev) => ({
          ...prev,
          title: parsed.title || prev.title,
          description: parsed.enhancedDescription || prev.description,
          location: parsed.location || prev.location,
          employmentType: parsed.employmentType || prev.employmentType,
          department: parsed.department || prev.department,
          salaryMin: parsed.salaryMin ? String(parsed.salaryMin) : prev.salaryMin,
          salaryMax: parsed.salaryMax ? String(parsed.salaryMax) : prev.salaryMax,
          requirements: parsed.requirements.length > 0 ? parsed.requirements : prev.requirements,
          requiredSkills: parsed.requiredSkills.length > 0 ? parsed.requiredSkills : prev.requiredSkills,
          preferredSkills: parsed.preferredSkills.length > 0 ? parsed.preferredSkills : prev.preferredSkills,
          benefits: parsed.benefits.length > 0 ? parsed.benefits : prev.benefits,
        }));

        setParseStatus("success");
        setParseMessage("Job description parsed and form fields populated!");
      } else {
        setParseStatus("error");
        setParseMessage(data.error || "Failed to parse file");
      }
    } catch (error) {
      console.error("Error uploading file:", error);
      setParseStatus("error");
      setParseMessage("An error occurred while parsing the file");
    } finally {
      setIsParsingFile(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleFileUpload(file);
    }
  }, [handleFileUpload]);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileUpload(file);
    }
  }, [handleFileUpload]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const addRequirement = () => {
    if (newRequirement.trim()) {
      setFormData((prev) => ({
        ...prev,
        requirements: [...prev.requirements, newRequirement.trim()],
      }));
      setNewRequirement("");
    }
  };

  const removeRequirement = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      requirements: prev.requirements.filter((_, i) => i !== index),
    }));
  };

  const addBenefit = () => {
    if (newBenefit.trim()) {
      setFormData((prev) => ({
        ...prev,
        benefits: [...prev.benefits, newBenefit.trim()],
      }));
      setNewBenefit("");
    }
  };

  const removeBenefit = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      benefits: prev.benefits.filter((_, i) => i !== index),
    }));
  };

  const addRequiredSkill = () => {
    if (newRequiredSkill.trim()) {
      setFormData((prev) => ({
        ...prev,
        requiredSkills: [...prev.requiredSkills, newRequiredSkill.trim()],
      }));
      setNewRequiredSkill("");
    }
  };

  const removeRequiredSkill = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      requiredSkills: prev.requiredSkills.filter((_, i) => i !== index),
    }));
  };

  const addPreferredSkill = () => {
    if (newPreferredSkill.trim()) {
      setFormData((prev) => ({
        ...prev,
        preferredSkills: [...prev.preferredSkills, newPreferredSkill.trim()],
      }));
      setNewPreferredSkill("");
    }
  };

  const removePreferredSkill = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      preferredSkills: prev.preferredSkills.filter((_, i) => i !== index),
    }));
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.title.trim()) {
      newErrors.title = "Job title is required";
    }
    if (!formData.department) {
      newErrors.department = "Department is required";
    }
    if (!formData.location.trim()) {
      newErrors.location = "Location is required";
    }
    if (!formData.employmentType) {
      newErrors.employmentType = "Employment type is required";
    }
    if (!formData.description.trim()) {
      newErrors.description = "Job description is required";
    }
    if (formData.requirements.length === 0) {
      newErrors.requirements = "At least one requirement is required";
    }
    if (formData.requiredSkills.length === 0) {
      newErrors.requiredSkills = "At least one required skill is required";
    }
    if (formData.preferredSkills.length === 0) {
      newErrors.preferredSkills = "At least one preferred skill is required";
    }
    if (formData.benefits.length === 0) {
      newErrors.benefits = "At least one benefit is required";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (action: "draft" | "approval" | "publish") => {
    if (!validateForm()) return;

    setIsSubmitting(true);
    setSubmitAction(action);

    try {
      // Determine status based on action
      // - draft: DRAFT status
      // - approval: DRAFT status with submitForApproval flag (for recruiters)
      // - publish: ACTIVE status (for hiring managers - directly publish)
      const status = action === "publish" ? "ACTIVE" : "DRAFT";

      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          salaryMin: formData.salaryMin ? parseInt(formData.salaryMin) : null,
          salaryMax: formData.salaryMax ? parseInt(formData.salaryMax) : null,
          status,
          submitForApproval: action === "approval",
        }),
      });

      const data = await response.json();

      if (data.success) {
        router.push("/dashboard/jobs");
      } else {
        setErrors({ submit: data.error || "Failed to create job" });
      }
    } catch (error) {
      console.error("Error creating job:", error);
      setErrors({ submit: "An error occurred. Please try again." });
    } finally {
      setIsSubmitting(false);
      setSubmitAction(null);
    }
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#F9FAFB]">
      {/* Header */}
      <div className="bg-white border-b border-[#E5E7EB] px-6 py-4">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard/jobs"
              className="p-2 hover:bg-[#F3F4F6] rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-[#6B7280]" />
            </Link>
            <div>
              <h1 className="text-xl font-semibold text-[#1F2937]">Create New Job</h1>
              <p className="text-sm text-[#6B7280]">
                Fill in the details and submit for approval
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Form */}
      <div className="max-w-4xl mx-auto p-6">
        {/* AI Import Section */}
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-6 mb-6">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-[#F3F4F6] rounded-lg">
              <Sparkles className="w-6 h-6 text-[#6366F1]" />
            </div>
            <div className="flex-1">
              <h3 className="text-base font-semibold text-[#1F2937] mb-1">
                Import Job Description with AI
              </h3>
              <p className="text-sm text-[#6B7280] mb-4">
                Upload a job description file and our AI will automatically extract and enhance the content,
                including required skills, preferred skills, and other details.
              </p>

              {/* Drop Zone */}
              <div
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                className={clsx(
                  "relative border-2 border-dashed rounded-lg p-6 transition-all cursor-pointer bg-white",
                  isDragOver
                    ? "border-[#6366F1] bg-[#EEF2FF]"
                    : "border-[#D1D5DB] hover:border-[#9CA3AF]",
                  isParsingFile && "pointer-events-none opacity-60"
                )}
              >
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.txt"
                  onChange={handleFileInputChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  disabled={isParsingFile}
                />

                <div className="flex flex-col items-center text-center">
                  {isParsingFile ? (
                    <>
                      <Loader2 className="w-8 h-8 text-[#6366F1] animate-spin mb-2" />
                      <p className="text-sm font-medium text-[#1F2937]">
                        Parsing {uploadedFileName}...
                      </p>
                      <p className="text-xs text-[#6B7280] mt-1">
                        AI is analyzing and enhancing your job description
                      </p>
                    </>
                  ) : (
                    <>
                      <Upload className="w-8 h-8 text-[#9CA3AF] mb-2" />
                      <p className="text-sm font-medium text-[#1F2937]">
                        Drop your job description file here or{" "}
                        <span className="text-[#6366F1]">browse</span>
                      </p>
                      <p className="text-xs text-[#6B7280] mt-1">
                        Supports PDF, DOC, DOCX, or TXT files up to 10MB
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Status Messages */}
              {parseStatus === "success" && (
                <div className="flex items-center gap-2 mt-3 p-3 bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg">
                  <CheckCircle2 className="w-5 h-5 text-[#059669]" />
                  <span className="text-sm text-[#065F46]">{parseMessage}</span>
                </div>
              )}

              {parseStatus === "error" && (
                <div className="flex items-center gap-2 mt-3 p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
                  <AlertCircle className="w-5 h-5 text-[#DC2626]" />
                  <span className="text-sm text-[#991B1B]">{parseMessage}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E5E7EB] shadow-sm">
          <div className="p-6 space-y-6">
            {/* Basic Info Section */}
            <div>
              <h2 className="text-sm font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
                <Briefcase className="w-4 h-4" />
                Basic Information
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-[#374151] mb-1">
                    Job Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    placeholder="e.g., Senior Software Engineer"
                    className={clsx(
                      "w-full h-10 px-3 rounded-lg border text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                      errors.title ? "border-red-500" : "border-[#E5E7EB]"
                    )}
                  />
                  {errors.title && (
                    <p className="text-xs text-red-500 mt-1">{errors.title}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#374151] mb-1">
                    Department <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="department"
                    value={formData.department}
                    onChange={handleInputChange}
                    className={clsx(
                      "w-full h-10 px-3 rounded-lg border text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all bg-white",
                      errors.department ? "border-red-500" : "border-[#E5E7EB]"
                    )}
                  >
                    <option value="">Select department</option>
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                  {errors.department && (
                    <p className="text-xs text-red-500 mt-1">{errors.department}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#374151] mb-1">
                    Employment Type <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="employmentType"
                    value={formData.employmentType}
                    onChange={handleInputChange}
                    className={clsx(
                      "w-full h-10 px-3 rounded-lg border text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all bg-white",
                      errors.employmentType ? "border-red-500" : "border-[#E5E7EB]"
                    )}
                  >
                    {employmentTypes.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                  {errors.employmentType && (
                    <p className="text-xs text-red-500 mt-1">{errors.employmentType}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Location Section */}
            <div>
              <h2 className="text-sm font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                Location <span className="text-red-500">*</span>
              </h2>
              <input
                type="text"
                name="location"
                value={formData.location}
                onChange={handleInputChange}
                placeholder="e.g., New York, NY or Remote"
                className={clsx(
                  "w-full h-10 px-3 rounded-lg border text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all",
                  errors.location ? "border-red-500" : "border-[#E5E7EB]"
                )}
              />
              {errors.location && (
                <p className="text-xs text-red-500 mt-1">{errors.location}</p>
              )}
            </div>

            {/* Salary Section */}
            <div>
              <h2 className="text-sm font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
                <DollarSign className="w-4 h-4" />
                Compensation
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#374151] mb-1">
                    Currency
                  </label>
                  <select
                    name="salaryCurrency"
                    value={formData.salaryCurrency}
                    onChange={handleInputChange}
                    className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all bg-white"
                  >
                    {currencies.map((currency) => (
                      <option key={currency} value={currency}>
                        {currency}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#374151] mb-1">
                    Minimum Salary
                  </label>
                  <input
                    type="number"
                    name="salaryMin"
                    value={formData.salaryMin}
                    onChange={handleInputChange}
                    placeholder="e.g., 80000"
                    className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#374151] mb-1">
                    Maximum Salary
                  </label>
                  <input
                    type="number"
                    name="salaryMax"
                    value={formData.salaryMax}
                    onChange={handleInputChange}
                    placeholder="e.g., 120000"
                    className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                  />
                </div>
              </div>
            </div>

            {/* Description Section */}
            <div>
              <h2 className="text-sm font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
                <FileText className="w-4 h-4" />
                Job Description <span className="text-red-500">*</span>
              </h2>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                rows={6}
                placeholder="Describe the role, responsibilities, and ideal candidate..."
                className={clsx(
                  "w-full px-3 py-2 rounded-lg border text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all resize-none",
                  errors.description ? "border-red-500" : "border-[#E5E7EB]"
                )}
              />
              {errors.description && (
                <p className="text-xs text-red-500 mt-1">{errors.description}</p>
              )}
            </div>

            {/* Requirements Section */}
            <div>
              <h2 className="text-sm font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
                <Building2 className="w-4 h-4" />
                Requirements <span className="text-red-500">*</span>
              </h2>
              <div className="flex gap-2 mb-3">
                <input
                  type="text"
                  value={newRequirement}
                  onChange={(e) => setNewRequirement(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addRequirement())}
                  placeholder="Add a requirement..."
                  className="flex-1 h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={addRequirement}
                  className="px-4 h-10 bg-[#F3F4F6] text-[#374151] rounded-lg text-sm font-medium hover:bg-[#E5E7EB] transition-colors flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>
              {formData.requirements.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {formData.requirements.map((req, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#F3F4F6] text-[#374151] rounded-full text-sm"
                    >
                      {req}
                      <button
                        type="button"
                        onClick={() => removeRequirement(index)}
                        className="hover:text-red-500 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {errors.requirements && (
                <p className="text-xs text-red-500 mt-2">{errors.requirements}</p>
              )}
            </div>

            {/* Required Skills Section */}
            <div>
              <h2 className="text-sm font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
                <Target className="w-4 h-4" />
                Required Skills <span className="text-red-500">*</span>
                <span className="text-xs font-normal text-[#6B7280]">(Must-have)</span>
              </h2>
              <div className="flex gap-2 mb-3">
                <input
                  type="text"
                  value={newRequiredSkill}
                  onChange={(e) => setNewRequiredSkill(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addRequiredSkill())}
                  placeholder="e.g., React, TypeScript, Node.js..."
                  className="flex-1 h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={addRequiredSkill}
                  className="px-4 h-10 bg-[#F3F4F6] text-[#374151] rounded-lg text-sm font-medium hover:bg-[#E5E7EB] transition-colors flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>
              {formData.requiredSkills.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {formData.requiredSkills.map((skill, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#FEE2E2] text-[#991B1B] rounded-full text-sm"
                    >
                      {skill}
                      <button
                        type="button"
                        onClick={() => removeRequiredSkill(index)}
                        className="hover:text-red-700 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {errors.requiredSkills && (
                <p className="text-xs text-red-500 mt-2">{errors.requiredSkills}</p>
              )}
            </div>

            {/* Preferred Skills Section */}
            <div>
              <h2 className="text-sm font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
                <Star className="w-4 h-4" />
                Preferred Skills <span className="text-red-500">*</span>
                <span className="text-xs font-normal text-[#6B7280]">(Nice-to-have)</span>
              </h2>
              <div className="flex gap-2 mb-3">
                <input
                  type="text"
                  value={newPreferredSkill}
                  onChange={(e) => setNewPreferredSkill(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addPreferredSkill())}
                  placeholder="e.g., GraphQL, AWS, Docker..."
                  className="flex-1 h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={addPreferredSkill}
                  className="px-4 h-10 bg-[#F3F4F6] text-[#374151] rounded-lg text-sm font-medium hover:bg-[#E5E7EB] transition-colors flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>
              {formData.preferredSkills.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {formData.preferredSkills.map((skill, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#FEF3C7] text-[#92400E] rounded-full text-sm"
                    >
                      {skill}
                      <button
                        type="button"
                        onClick={() => removePreferredSkill(index)}
                        className="hover:text-amber-700 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {errors.preferredSkills && (
                <p className="text-xs text-red-500 mt-2">{errors.preferredSkills}</p>
              )}
            </div>

            {/* Benefits Section */}
            <div>
              <h2 className="text-sm font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
                <Gift className="w-4 h-4" />
                Benefits <span className="text-red-500">*</span>
              </h2>
              <div className="flex gap-2 mb-3">
                <input
                  type="text"
                  value={newBenefit}
                  onChange={(e) => setNewBenefit(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addBenefit())}
                  placeholder="Add a benefit..."
                  className="flex-1 h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={addBenefit}
                  className="px-4 h-10 bg-[#F3F4F6] text-[#374151] rounded-lg text-sm font-medium hover:bg-[#E5E7EB] transition-colors flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>
              {formData.benefits.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {formData.benefits.map((benefit, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#DBEAFE] text-[#1E40AF] rounded-full text-sm"
                    >
                      {benefit}
                      <button
                        type="button"
                        onClick={() => removeBenefit(index)}
                        className="hover:text-red-500 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {errors.benefits && (
                <p className="text-xs text-red-500 mt-2">{errors.benefits}</p>
              )}
            </div>

            {/* Error Message */}
            {errors.submit && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-600">{errors.submit}</p>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between gap-4 p-6 border-t border-[#E5E7EB] bg-[#F9FAFB] rounded-b-xl">
            <Link
              href="/dashboard/jobs"
              className="px-4 py-2 text-sm font-medium text-[#6B7280] hover:text-[#1F2937] transition-colors"
            >
              Cancel
            </Link>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleSubmit("draft")}
                disabled={isSubmitting}
                className="px-4 py-2 border border-[#E5E7EB] rounded-lg text-sm font-medium text-[#374151] hover:bg-[#F3F4F6] transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {isSubmitting && submitAction === "draft" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Save as Draft
              </button>
              {isHiringManager ? (
                /* Hiring Managers can publish jobs directly */
                <button
                  type="button"
                  onClick={() => handleSubmit("publish")}
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary-hover transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  {isSubmitting && submitAction === "publish" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Rocket className="w-4 h-4" />
                  )}
                  Publish Job
                </button>
              ) : (
                /* Recruiters submit for approval */
                <button
                  type="button"
                  onClick={() => handleSubmit("approval")}
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary-hover transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  {isSubmitting && submitAction === "approval" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Submit for Approval
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
