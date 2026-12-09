"use client";

import { useState, useEffect, use } from "react";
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
  AlertCircle,
  Target,
  Star,
  Trash2,
  Rocket,
  MessageSquare,
  Clock,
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

const currencies = ["SAR", "USD", "EUR", "GBP", "AED", "CAD", "AUD"];

interface JobData {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  employmentType: string;
  department: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  requirements: string[];
  requiredSkills: string[];
  preferredSkills: string[];
  benefits: string[];
  status: string;
}

interface ApprovalComment {
  id: string;
  content: string;
  actionType: string;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
    role: string;
  };
}

interface ApprovalRequest {
  id: string;
  status: string;
  createdAt: string;
  comments: ApprovalComment[];
}

export default function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { canApproveJobs } = useUser();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [submitAction, setSubmitAction] = useState<"draft" | "approval" | "publish" | null>(null);
  const [jobStatus, setJobStatus] = useState<string>("DRAFT");

  // Approval workflow states
  const [approvalRequest, setApprovalRequest] = useState<ApprovalRequest | null>(null);
  const [responseComment, setResponseComment] = useState("");
  const [isResubmitting, setIsResubmitting] = useState(false);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    location: "",
    employmentType: "FULL_TIME",
    department: "",
    salaryMin: "",
    salaryMax: "",
    salaryCurrency: "SAR",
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

  // Fetch job data and approval status
  useEffect(() => {
    const fetchJob = async () => {
      try {
        // Fetch job and approval data in parallel
        const [jobResponse, approvalResponse] = await Promise.all([
          fetch(`/api/jobs/${id}`),
          fetch(`/api/jobs/${id}/approval`),
        ]);

        const jobData = await jobResponse.json();
        const approvalData = await approvalResponse.json();

        if (jobData.success) {
          const job: JobData = jobData.data;
          setJobStatus(job.status);

          // If not a draft, redirect to the job details page
          // Exception: Hiring managers can edit any job
          if (job.status !== "DRAFT" && !canApproveJobs) {
            router.push(`/dashboard/jobs/${id}`);
            return;
          }

          // Check if job is awaiting approval (PENDING or REVISION_SUBMITTED)
          // In these states, recruiters should not be able to edit
          // But hiring managers CAN edit jobs awaiting their approval
          if (approvalData.success && approvalData.data && !canApproveJobs) {
            const approvalStatus = approvalData.data.status;
            if (approvalStatus === "PENDING" || approvalStatus === "REVISION_SUBMITTED") {
              // Redirect to job details - editing is locked while awaiting approval
              router.push(`/dashboard/jobs/${id}`);
              return;
            }
          }

          setFormData({
            title: job.title || "",
            description: job.description || "",
            location: job.location || "",
            employmentType: job.employmentType || "FULL_TIME",
            department: job.department || "",
            salaryMin: job.salaryMin ? String(job.salaryMin) : "",
            salaryMax: job.salaryMax ? String(job.salaryMax) : "",
            salaryCurrency: job.salaryCurrency || "SAR",
            requirements: job.requirements || [],
            requiredSkills: job.requiredSkills || [],
            preferredSkills: job.preferredSkills || [],
            benefits: job.benefits || [],
          });
        } else {
          setErrors({ fetch: "Job not found" });
        }

        // Set approval request if exists
        if (approvalData.success && approvalData.data) {
          setApprovalRequest(approvalData.data);
        }
      } catch (error) {
        console.error("Error fetching job:", error);
        setErrors({ fetch: "Failed to load job data" });
      } finally {
        setIsLoading(false);
      }
    };

    fetchJob();
  }, [id, router, canApproveJobs]);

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

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (action: "draft" | "approval" | "publish") => {
    // Validate form for approval or publish actions
    if ((action === "approval" || action === "publish") && !validateForm()) return;

    setIsSubmitting(true);
    setSubmitAction(action);

    try {
      // Determine status based on action
      // - draft: DRAFT status
      // - approval: ACTIVE status (for recruiters submitting for approval)
      // - publish: ACTIVE status (for hiring managers - directly publish)
      const status = action === "draft" ? "DRAFT" : "ACTIVE";

      const response = await fetch(`/api/jobs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formData.title,
          description: formData.description,
          location: formData.location,
          employmentType: formData.employmentType,
          department: formData.department,
          salaryMin: formData.salaryMin ? parseInt(formData.salaryMin) : null,
          salaryMax: formData.salaryMax ? parseInt(formData.salaryMax) : null,
          requirements: formData.requirements,
          requiredSkills: formData.requiredSkills,
          preferredSkills: formData.preferredSkills,
          benefits: formData.benefits,
          status,
        }),
      });

      const data = await response.json();

      if (data.success) {
        router.push("/dashboard/jobs");
      } else {
        setErrors({ submit: data.error || "Failed to update job" });
      }
    } catch (error) {
      console.error("Error updating job:", error);
      setErrors({ submit: "An error occurred. Please try again." });
    } finally {
      setIsSubmitting(false);
      setSubmitAction(null);
    }
  };

  const handleDeleteClick = () => {
    setShowDeleteModal(true);
  };

  const handleDeleteConfirm = async () => {
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/jobs/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (data.success) {
        router.push("/dashboard/jobs");
      } else {
        setErrors({ submit: data.error || "Failed to delete job" });
        setShowDeleteModal(false);
      }
    } catch (error) {
      console.error("Error deleting job:", error);
      setErrors({ submit: "An error occurred. Please try again." });
      setShowDeleteModal(false);
    } finally {
      setIsDeleting(false);
    }
  };

  // Handle resubmit after making changes
  const handleResubmit = async () => {
    if (!validateForm()) return;

    setIsResubmitting(true);

    try {
      // First save the job changes
      const saveResponse = await fetch(`/api/jobs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formData.title,
          description: formData.description,
          location: formData.location,
          employmentType: formData.employmentType,
          department: formData.department,
          salaryMin: formData.salaryMin ? parseInt(formData.salaryMin) : null,
          salaryMax: formData.salaryMax ? parseInt(formData.salaryMax) : null,
          requirements: formData.requirements,
          requiredSkills: formData.requiredSkills,
          preferredSkills: formData.preferredSkills,
          benefits: formData.benefits,
          status: "DRAFT", // Keep as draft
        }),
      });

      if (!saveResponse.ok) {
        throw new Error("Failed to save changes");
      }

      // Then resubmit for approval with the response comment
      const approvalResponse = await fetch(`/api/jobs/${id}/approval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "provide_info",
          comment: responseComment || "Changes made as requested. Please review.",
        }),
      });

      const approvalData = await approvalResponse.json();

      if (approvalData.success) {
        router.push("/dashboard/jobs");
      } else {
        setErrors({ submit: approvalData.error || "Failed to resubmit for approval" });
      }
    } catch (error) {
      console.error("Error resubmitting:", error);
      setErrors({ submit: "An error occurred. Please try again." });
    } finally {
      setIsResubmitting(false);
    }
  };

  // Format date helper
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  // Check if info was requested
  const infoRequested = approvalRequest?.status === "MORE_INFO_REQUESTED";

  // Get latest info request comments
  const infoRequestComments = approvalRequest?.comments?.filter(
    (c) => c.actionType === "request_info"
  ) || [];

  if (isLoading) {
    return (
      <div className="min-h-[calc(100vh-56px)] bg-gray-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-sm text-gray-500">Loading job details...</p>
        </div>
      </div>
    );
  }

  if (errors.fetch) {
    return (
      <div className="min-h-[calc(100vh-56px)] bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-lg font-semibold text-gray-800 mb-2">Error</h2>
          <p className="text-sm text-gray-500 mb-4">{errors.fetch}</p>
          <Link
            href="/dashboard/jobs"
            className="text-primary hover:underline text-sm"
          >
            Back to Jobs
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-64px)]">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link
                href="/dashboard/jobs"
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors" aria-label="Back to jobs">
                <ArrowLeft className="w-5 h-5 text-gray-500" />
              </Link>
              <div>
                <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-ink">Edit Draft Job</h1>
                <p className="text-sm text-gray-500">
                  Update the details and submit for approval
                </p>
              </div>
            </div>
            <div className="relative">
              <button
                onClick={handleDeleteClick}
                disabled={isDeleting}
                className="px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {isDeleting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                Delete Draft
              </button>

              {/* Delete Confirmation Modal */}
              {showDeleteModal && (
                <div className="absolute top-full right-0 mt-2 w-72 bg-white rounded-lg shadow-lg border border-gray-200 p-4 z-50">
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-red-100 rounded-full">
                      <AlertCircle className="w-5 h-5 text-red-600" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-sm font-semibold text-gray-800">Delete this draft?</h3>
                      <p className="text-xs text-gray-500 mt-1">
                        This action cannot be undone. The draft will be permanently removed.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 mt-4">
                    <button
                      onClick={() => setShowDeleteModal(false)}
                      disabled={isDeleting}
                      className="px-3 py-1.5 text-sm font-medium text-gray-500 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleDeleteConfirm}
                      disabled={isDeleting}
                      className="px-3 py-1.5 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1"
                    >
                      {isDeleting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Deleting...
                        </>
                      ) : (
                        "Delete"
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Form */}
      <div className="max-w-4xl mx-auto p-6">
        {/* Info Request Banner - shown when hiring manager requested more info */}
        {infoRequested && infoRequestComments.length > 0 && (
          <div className="bg-amber-100 border border-amber-500 rounded-xl p-6 mb-6">
            <div className="flex items-start gap-4">
              <div className="p-2 bg-amber-200 rounded-lg">
                <MessageSquare className="w-5 h-5 text-amber-700" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-semibold text-amber-800 mb-1">
                  Changes Requested
                </h3>
                <p className="text-sm text-amber-700 mb-4">
                  The hiring manager has requested additional information before this job can be approved.
                </p>

                {/* Display HM comments */}
                <div className="space-y-3 mb-4">
                  {infoRequestComments.map((comment) => (
                    <div
                      key={comment.id}
                      className="bg-white/70 rounded-lg p-4 border border-amber-500/30"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        {comment.user.avatarUrl ? (
                          <img
                            src={comment.user.avatarUrl}
                            alt={comment.user.fullName}
                            className="w-6 h-6 rounded-full"
                          />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-amber-500 flex items-center justify-center">
                            <span className="text-xs font-medium text-white">
                              {comment.user.fullName.charAt(0)}
                            </span>
                          </div>
                        )}
                        <span className="text-sm font-medium text-amber-800">
                          {comment.user.fullName}
                        </span>
                        <span className="text-xs text-amber-700 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDate(comment.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm text-[#78350F]">{comment.content}</p>
                    </div>
                  ))}
                </div>

                {/* Response textarea */}
                <div className="bg-white/50 rounded-lg p-4 border border-amber-500/30">
                  <label htmlFor="job-title" className="block text-sm font-medium text-amber-800 mb-2">
                    Your Response (optional)
                  </label>
                  <textarea
                    value={responseComment}
                    onChange={(e) => setResponseComment(e.target.value)}
                    placeholder="Explain the changes you've made or provide additional context..."
                    rows={3}
                    className="w-full px-3 py-2 rounded-lg border border-amber-500/50 text-sm focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 outline-none transition-all resize-none bg-white"
                  />
                  <p className="text-xs text-amber-700 mt-1">
                    Make your changes in the form below, then click &quot;Save & Resubmit&quot; to send back for approval.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
          <div className="p-6 space-y-6">
            {/* Basic Info Section */}
            <div>
              <h2 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <Briefcase className="w-4 h-4" />
                Basic Information
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Job Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    id="job-title"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    placeholder="e.g., Senior Software Engineer"
                    className={clsx(
                      "w-full h-10 px-3 rounded-lg border text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink outline-none transition-all",
                      errors.title ? "border-red-500" : "border-gray-200"
                    )}
                  />
                  {errors.title && (
                    <p className="text-xs text-red-500 mt-1">{errors.title}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="job-department" className="block text-sm font-medium text-gray-700 mb-1">
                    Department <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="job-department"
                    name="department"
                    value={formData.department}
                    onChange={handleInputChange}
                    className={clsx(
                      "w-full h-10 px-3 rounded-lg border text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink outline-none transition-all bg-white",
                      errors.department ? "border-red-500" : "border-gray-200"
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
                  <label htmlFor="job-employmentType" className="block text-sm font-medium text-gray-700 mb-1">
                    Employment Type <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="job-employmentType"
                    name="employmentType"
                    value={formData.employmentType}
                    onChange={handleInputChange}
                    className={clsx(
                      "w-full h-10 px-3 rounded-lg border text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink outline-none transition-all bg-white",
                      errors.employmentType ? "border-red-500" : "border-gray-200"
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
              <h2 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                Location <span className="text-red-500">*</span>
              </h2>
              <input
                type="text"
                name="location"
                value={formData.location}
                onChange={handleInputChange}
                placeholder="e.g., Riyadh, Saudi Arabia or Remote"
                className={clsx(
                  "w-full h-10 px-3 rounded-lg border text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink outline-none transition-all",
                  errors.location ? "border-red-500" : "border-gray-200"
                )}
              />
              {errors.location && (
                <p className="text-xs text-red-500 mt-1">{errors.location}</p>
              )}
            </div>

            {/* Salary Section */}
            <div>
              <h2 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <DollarSign className="w-4 h-4" />
                Compensation
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="job-salaryCurrency" className="block text-sm font-medium text-gray-700 mb-1">
                    Currency
                  </label>
                  <select
                    id="job-salaryCurrency"
                    name="salaryCurrency"
                    value={formData.salaryCurrency}
                    onChange={handleInputChange}
                    className="w-full h-10 px-3 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink outline-none transition-all bg-white"
                  >
                    {currencies.map((currency) => (
                      <option key={currency} value={currency}>
                        {currency}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="job-salaryMin" className="block text-sm font-medium text-gray-700 mb-1">
                    Minimum Salary
                  </label>
                  <input
                    type="number"
                    id="job-salaryMin"
                    name="salaryMin"
                    value={formData.salaryMin}
                    onChange={handleInputChange}
                    placeholder="e.g., 80000"
                    className="w-full h-10 px-3 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink outline-none transition-all"
                  />
                </div>
                <div>
                  <label htmlFor="job-salaryMax" className="block text-sm font-medium text-gray-700 mb-1">
                    Maximum Salary
                  </label>
                  <input
                    type="number"
                    id="job-salaryMax"
                    name="salaryMax"
                    value={formData.salaryMax}
                    onChange={handleInputChange}
                    placeholder="e.g., 120000"
                    className="w-full h-10 px-3 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink outline-none transition-all"
                  />
                </div>
              </div>
            </div>

            {/* Description Section */}
            <div>
              <h2 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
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
                  "w-full px-3 py-2 rounded-lg border text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink outline-none transition-all resize-none",
                  errors.description ? "border-red-500" : "border-gray-200"
                )}
              />
              {errors.description && (
                <p className="text-xs text-red-500 mt-1">{errors.description}</p>
              )}
            </div>

            {/* Requirements Section */}
            <div>
              <h2 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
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
                  className="flex-1 h-10 px-3 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={addRequirement}
                  className="px-4 h-10 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors flex items-center gap-1"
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
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-full text-sm"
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
              <h2 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <Target className="w-4 h-4" />
                Required Skills
                <span className="text-xs font-normal text-gray-500">(Must-have)</span>
              </h2>
              <div className="flex gap-2 mb-3">
                <input
                  type="text"
                  value={newRequiredSkill}
                  onChange={(e) => setNewRequiredSkill(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addRequiredSkill())}
                  placeholder="e.g., React, TypeScript, Node.js..."
                  className="flex-1 h-10 px-3 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={addRequiredSkill}
                  className="px-4 h-10 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors flex items-center gap-1"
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
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-primary-100 text-primary-800 rounded-full text-sm"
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
            </div>

            {/* Preferred Skills Section */}
            <div>
              <h2 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <Star className="w-4 h-4" />
                Preferred Skills
                <span className="text-xs font-normal text-gray-500">(Nice-to-have)</span>
              </h2>
              <div className="flex gap-2 mb-3">
                <input
                  type="text"
                  value={newPreferredSkill}
                  onChange={(e) => setNewPreferredSkill(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addPreferredSkill())}
                  placeholder="e.g., GraphQL, AWS, Docker..."
                  className="flex-1 h-10 px-3 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={addPreferredSkill}
                  className="px-4 h-10 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors flex items-center gap-1"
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
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-100 text-amber-800 rounded-full text-sm"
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
            </div>

            {/* Benefits Section */}
            <div>
              <h2 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <Gift className="w-4 h-4" />
                Benefits
              </h2>
              <div className="flex gap-2 mb-3">
                <input
                  type="text"
                  value={newBenefit}
                  onChange={(e) => setNewBenefit(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addBenefit())}
                  placeholder="Add a benefit..."
                  className="flex-1 h-10 px-3 rounded-lg border border-gray-200 text-sm focus:ring-2 focus:ring-ink/10 focus:border-ink outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={addBenefit}
                  className="px-4 h-10 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors flex items-center gap-1"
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
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-100 text-blue-800 rounded-full text-sm"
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
          <div className="flex items-center justify-between gap-4 p-6 border-t border-gray-200 bg-gray-50 rounded-b-xl">
            <Link
              href="/dashboard/jobs"
              className="px-4 py-2 text-sm font-medium text-gray-500 hover:text-gray-800 transition-colors"
            >
              Cancel
            </Link>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleSubmit("draft")}
                disabled={isSubmitting || isResubmitting}
                className="px-4 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {isSubmitting && submitAction === "draft" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Save Draft
              </button>
              {canApproveJobs ? (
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
              ) : infoRequested ? (
                /* Recruiters resubmit after making changes */
                <button
                  type="button"
                  onClick={handleResubmit}
                  disabled={isResubmitting}
                  className="px-4 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium hover:bg-amber-600 transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  {isResubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Save & Resubmit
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
