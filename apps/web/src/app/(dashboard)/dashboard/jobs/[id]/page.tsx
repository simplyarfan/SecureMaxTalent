"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { clsx } from "clsx";
import useSWR from "swr";
import {
  ArrowLeft,
  ChevronDown,
  Search,
  Users,
  UserPlus,
  ExternalLink,
  Copy,
  Share2,
  Clock,
} from "lucide-react";
import { JobDetailSkeleton } from "@/components/ui/Skeleton";
import AddExistingCandidateModal from "@/components/modals/AddExistingCandidateModal";
import { PipelineBoard } from "./PipelineBoard";

// Types
interface Candidate {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  avatarUrl?: string;
  skills?: string[];
  currentTitle?: string;
  currentCompany?: string;
}

interface Application {
  id: string;
  status: string;
  source?: string;
  rejectedAtStage?: string;
  withdrawnAtStage?: string;
  createdAt: string;
  candidate: Candidate;
  isGuest?: boolean;
  isRegistered?: boolean;
  otherApplicationsCount?: number;
}

interface JobData {
  id: string;
  title: string;
  description?: string;
  location?: string;
  employmentType?: string;
  salaryMin?: number;
  salaryMax?: number;
  requirements?: string[];
  requiredSkills?: string[];
  preferredSkills?: string[];
  benefits?: string[];
  department?: string;
  status: string;
  visibility?: string;
  createdAt: string;
  publishedAt?: string;
  closedAt?: string;
  createdBy?: {
    id: string;
    fullName: string;
    avatarUrl?: string;
  };
  applications: Application[];
  pipeline: {
    new: number;
    screening: number;
    interview: number;
    offer: number;
    hired: number;
    rejected: number;
    withdrawn: number;
  };
  totalApplications: number;
}

// Tabs for job detail page
const tabs = [
  { key: "applicants", label: "Pipeline" },
  { key: "jobAd", label: "Job ad" },
  { key: "jobDetails", label: "Job details" },
  { key: "interviews", label: "Interviews" },
];


interface JobResponse {
  success: boolean;
  data: JobData;
  error?: string;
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
  updatedAt: string;
  requestedBy: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
    role: string;
  };
  comments: ApprovalComment[];
}

interface ApprovalResponse {
  success: boolean;
  data: ApprovalRequest | null;
}

export default function JobDetailClient() {
  const params = useParams();
  const jobId = params?.id as string;

  const [activeTab, setActiveTab] = useState("applicants");
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showVisibilityDropdown, setShowVisibilityDropdown] = useState(false);

  // Add Candidate Modal
  const [showAddCandidateModal, setShowAddCandidateModal] = useState(false);

  // Share button copied state
  const [copied, setCopied] = useState(false);

  // SWR for instant data fetching with caching
  const { data: jobData, mutate } = useSWR<JobResponse>(
    jobId ? `/api/jobs/${jobId}` : null,
    undefined
  );

  // Fetch approval status
  const { data: approvalData } = useSWR<ApprovalResponse>(
    jobId ? `/api/jobs/${jobId}/approval` : null
  );

  const job = jobData?.success ? jobData.data : null;
  const error = jobData && !jobData.success ? jobData.error : null;
  const approvalRequest = approvalData?.success ? approvalData.data : null;

  // Check if job is awaiting approval (locked from editing)
  const isAwaitingApproval = approvalRequest?.status === "PENDING" || approvalRequest?.status === "REVISION_SUBMITTED";

  // Get avatar initials from full name
  // Format date like "Jun 17, 2025"
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  // Format salary range
  const formatSalary = (min?: number, max?: number) => {
    if (!min && !max) return null;
    const formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "SAR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
    if (min && max) {
      return `${formatter.format(min)} - ${formatter.format(max)}`;
    }
    if (min) return `From ${formatter.format(min)}`;
    if (max) return `Up to ${formatter.format(max)}`;
    return null;
  };

  // Handle candidate added from modal
  const handleCandidateCreated = () => {
    mutate(); // Refresh job data to show new applicant
  };

  // Careers app URL for job page
  const careersBaseUrl = process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";
  const jobPageUrl = `${careersBaseUrl}/jobs/${jobId}`;

  // Handle share button - copy job link to clipboard
  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(jobPageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy link:", err);
    }
  };

  // Format visibility display
  const formatVisibility = (visibility?: string) => {
    if (!visibility) return "Private";
    return visibility.charAt(0) + visibility.slice(1).toLowerCase();
  };


  // Update job status
  const updateJobStatus = async (newStatus: string) => {
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        mutate();
      }
    } catch (error) {
      console.error("Failed to update job status:", error);
    }
    setShowStatusDropdown(false);
  };

  // Update job visibility
  const updateJobVisibility = async (newVisibility: string) => {
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: newVisibility }),
      });
      if (res.ok) {
        mutate();
      }
    } catch (error) {
      console.error("Failed to update job visibility:", error);
    }
    setShowVisibilityDropdown(false);
  };

  // Get job status display
  const getJobStatusDisplay = (status: string) => {
    switch (status) {
      case "DRAFT": return "Draft";
      case "ACTIVE": return "Active";
      case "PAUSED": return "Paused";
      case "ARCHIVED": return "Closed";
      default: return status;
    }
  };

  // Get status color
  const getJobStatusColor = (status: string) => {
    switch (status) {
      case "ACTIVE": return "bg-emerald-500";
      case "DRAFT": return "bg-gray-400";
      case "PAUSED": return "bg-amber-500";
      case "ARCHIVED": return "bg-red-500";
      default: return "bg-gray-500";
    }
  };


  // Get source display text

  // Show skeleton while loading
  if (!jobData) {
    return <JobDetailSkeleton />;
  }

  if (error || !job) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[calc(100vh-56px)] gap-4">
        <div className="text-center">
          <Users className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <h2 className="text-lg font-semibold text-gray-800 mb-2">Job not found</h2>
          <p className="text-gray-500 mb-4">{error || "The job you're looking for doesn't exist."}</p>
          <Link
            href="/dashboard/jobs"
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
          >
            Back to Jobs
          </Link>
        </div>
      </div>
    );
  }


  // Format date for banner
  const formatApprovalDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-white pb-32">
      {/* Awaiting Approval Banner */}
      {isAwaitingApproval && (
        <div className="bg-blue-100 border-b border-[#93C5FD] px-6 py-4">
          <div className="flex items-start gap-4">
            <div className="p-2 bg-blue-500 rounded-lg flex-shrink-0">
              <Clock className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1">
              <h3 className="text-base font-semibold text-blue-800 mb-1">
                Awaiting Approval
              </h3>
              <p className="text-sm text-[#1E3A8A]">
                This job is pending approval. Editing is locked until approval is granted or changes are requested.
              </p>
              {approvalRequest && (
                <div className="flex items-center gap-4 mt-2 text-sm text-[#1E3A8A]">
                  <span className="flex items-center gap-1.5">
                    <span className="font-medium">Submitted by:</span>
                    {approvalRequest.requestedBy?.fullName || "Unknown"}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="font-medium">Status:</span>
                    {approvalRequest.status === "REVISION_SUBMITTED" ? "Revision Submitted" : "Pending Review"}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="font-medium">Submitted:</span>
                    {formatApprovalDate(approvalRequest.createdAt)}
                  </span>
                </div>
              )}
              <Link
                href="/dashboard/jobs/approvals"
                className="inline-flex items-center gap-1.5 mt-3 text-sm font-medium text-blue-800 hover:text-[#1E3A8A] transition-colors"
              >
                View in Approvals
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="border-b border-gray-200 px-4 py-4 sm:px-6">
        {/* Back Link */}
        <Link
          href="/dashboard/jobs"
          className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 mb-3 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Jobs
        </Link>

        {/* Title Row */}
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="mb-1.5 text-[28px] font-semibold leading-tight tracking-[-0.025em] text-ink">{job.title}</h1>
            <div className="flex items-center gap-3">
              {/* Job Status - Dropdown only if not awaiting approval */}
              {isAwaitingApproval ? (
                <div className="flex items-center gap-1.5 text-sm text-gray-800">
                  <span className={clsx("w-2 h-2 rounded-full", getJobStatusColor(job.status))}></span>
                  <span>{getJobStatusDisplay(job.status)}</span>
                </div>
              ) : (
                <div className="relative">
                  <button
                    onClick={() => setShowStatusDropdown(!showStatusDropdown)}
                    className="flex items-center gap-1.5 text-sm text-gray-800"
                  >
                    <span className={clsx("w-2 h-2 rounded-full", getJobStatusColor(job.status))}></span>
                    <span>{getJobStatusDisplay(job.status)}</span>
                    <ChevronDown className="w-4 h-4 text-gray-500" />
                  </button>
                  {showStatusDropdown && (
                    <div className="absolute top-full left-0 mt-1 w-36 bg-white border border-gray-200 rounded-lg shadow-lg z-10">
                      <div className="py-1">
                        {[
                          { value: "DRAFT", label: "Draft", color: "bg-gray-400" },
                          { value: "ACTIVE", label: "Active", color: "bg-emerald-500" },
                          { value: "PAUSED", label: "Paused", color: "bg-amber-500" },
                          { value: "ARCHIVED", label: "Closed", color: "bg-red-500" },
                        ]
                          // Don't allow changing to DRAFT if job has been published
                          .filter((status) => status.value !== "DRAFT" || job.status === "DRAFT")
                          .map((status) => (
                          <button
                            key={status.value}
                            onClick={() => updateJobStatus(status.value)}
                            className={clsx(
                              "w-full px-3 py-2 text-sm text-left text-gray-800 hover:bg-gray-100 flex items-center gap-2",
                              job.status === status.value && "bg-gray-100"
                            )}
                          >
                            <span className={clsx("w-2 h-2 rounded-full", status.color)}></span>
                            {status.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Visibility - Dropdown only if not awaiting approval */}
              {isAwaitingApproval ? (
                <span className="text-sm text-gray-500">{formatVisibility(job.visibility)}</span>
              ) : (
                <div className="relative">
                  <button
                    onClick={() => setShowVisibilityDropdown(!showVisibilityDropdown)}
                    className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"
                  >
                    <span>{formatVisibility(job.visibility)}</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  {showVisibilityDropdown && (
                    <div className="absolute top-full left-0 mt-1 w-32 bg-white border border-gray-200 rounded-lg shadow-lg z-10">
                      <div className="py-1">
                        {["PUBLIC", "PRIVATE", "INTERNAL"].map((vis) => (
                          <button
                            key={vis}
                            onClick={() => updateJobVisibility(vis)}
                            className={clsx(
                              "w-full px-3 py-2 text-sm text-left text-gray-800 hover:bg-gray-100",
                              (job.visibility || "PRIVATE") === vis && "bg-gray-100"
                            )}
                          >
                            {formatVisibility(vis)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons - Hide for jobs awaiting approval */}
          {!isAwaitingApproval && job.status === "ACTIVE" && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowAddCandidateModal(true)}
                className="flex items-center gap-2 whitespace-nowrap px-3 py-1.5 text-sm font-medium text-gray-800 border border-gray-200 rounded-md hover:bg-gray-100 transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                Add candidate
              </button>
              <button
                onClick={handleShare}
                className={clsx(
                  "flex items-center gap-2 whitespace-nowrap px-3 py-1.5 text-sm font-medium rounded-md transition-colors",
                  copied
                    ? "text-emerald-700 bg-emerald-50 border border-emerald-200"
                    : "text-gray-800 border border-gray-200 hover:bg-gray-100"
                )}
              >
                {copied ? (
                  <>
                    <Copy className="w-4 h-4" />
                    Copied to Clipboard
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    Share
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Job Meta Info */}
        <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-500">
          {job.location && (
            <>
              <span>{job.location}</span>
              <span>•</span>
            </>
          )}
          {formatSalary(job.salaryMin, job.salaryMax) && (
            <>
              <span className="whitespace-nowrap font-medium text-emerald-700">{formatSalary(job.salaryMin, job.salaryMax)}</span>
              <span>•</span>
            </>
          )}
          <span className="whitespace-nowrap">Created: {formatDate(job.createdAt)}</span>
          {/* Only show Careers Page Link for ACTIVE jobs that are visible */}
          {job.status === "ACTIVE" && (
            <>
              <span>•</span>
              <a
                href={jobPageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 whitespace-nowrap text-blue-600 hover:underline"
              >
                View on careers site
                <ExternalLink className="w-3 h-3" />
              </a>
            </>
          )}
        </div>

      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 px-4 sm:px-6">
        <div className="flex items-center gap-6 overflow-x-auto sm:gap-8">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={clsx(
                "-mb-[1px] whitespace-nowrap border-b-2 py-3 text-sm font-medium transition-colors",
                activeTab === tab.key
                  ? "border-ink text-ink"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-4 sm:p-6">
        {activeTab === "applicants" && (
          <PipelineBoard jobId={jobId} applications={job.applications} onChanged={() => mutate()} />
        )}

        {activeTab === "jobDetails" && (
          <div className="max-w-4xl space-y-6">
            {/* Job Overview Card - Enhanced */}
            <div className="bg-gradient-to-br from-slate-50 to-blue-50 border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-gray-800 mb-5 flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Users className="w-4 h-4 text-primary" />
                </div>
                Job Overview
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                {job.department && (
                  <div className="bg-white rounded-lg p-4 border border-slate-100 shadow-sm">
                    <p className="text-xs text-gray-500 mb-1 uppercase tracking-wide">Department</p>
                    <p className="text-sm font-semibold text-gray-800">{job.department}</p>
                  </div>
                )}
                {job.employmentType && (
                  <div className="bg-white rounded-lg p-4 border border-slate-100 shadow-sm">
                    <p className="text-xs text-gray-500 mb-1 uppercase tracking-wide">Type</p>
                    <p className="text-sm font-semibold text-gray-800">
                      {job.employmentType.replace("_", "-")}
                    </p>
                  </div>
                )}
                {job.location && (
                  <div className="bg-white rounded-lg p-4 border border-slate-100 shadow-sm">
                    <p className="text-xs text-gray-500 mb-1 uppercase tracking-wide">Location</p>
                    <p className="text-sm font-semibold text-gray-800">{job.location}</p>
                  </div>
                )}
                {(job.salaryMin || job.salaryMax) && (
                  <div className="bg-white rounded-lg p-4 border border-slate-100 shadow-sm">
                    <p className="text-xs text-gray-500 mb-1 uppercase tracking-wide">Salary</p>
                    <p className="text-sm font-semibold text-emerald-700">
                      {formatSalary(job.salaryMin, job.salaryMax)}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Description */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
              <h3 className="text-base font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center">
                  <Search className="w-4 h-4 text-amber-600" />
                </div>
                About the Role
              </h3>
              <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap">
                {job.description || "No description provided."}
              </p>
            </div>

            {/* Requirements */}
            {job.requirements && job.requirements.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                <h3 className="text-base font-semibold text-gray-800 mb-4 flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
                    <Clock className="w-4 h-4 text-blue-600" />
                  </div>
                  Requirements
                </h3>
                <ul className="space-y-3">
                  {job.requirements.map((req, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 flex-shrink-0" />
                      <span className="text-sm text-gray-600">{req}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Skills Section */}
            {((job.requiredSkills && job.requiredSkills.length > 0) || (job.preferredSkills && job.preferredSkills.length > 0)) && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                <h3 className="text-base font-semibold text-gray-800 mb-5 flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center">
                    <Users className="w-4 h-4 text-purple-600" />
                  </div>
                  Skills
                </h3>
                <div className="space-y-5">
                  {job.requiredSkills && job.requiredSkills.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Required Skills</p>
                      <div className="flex flex-wrap gap-2">
                        {job.requiredSkills.map((skill, idx) => (
                          <span
                            key={idx}
                            className="px-3 py-1.5 bg-purple-50 text-purple-700 text-sm font-medium rounded-full border border-purple-100"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {job.preferredSkills && job.preferredSkills.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Nice to Have</p>
                      <div className="flex flex-wrap gap-2">
                        {job.preferredSkills.map((skill, idx) => (
                          <span
                            key={idx}
                            className="px-3 py-1.5 bg-cyan-50 text-cyan-700 text-sm font-medium rounded-full border border-cyan-100"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Benefits */}
            {job.benefits && job.benefits.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                <h3 className="text-base font-semibold text-gray-800 mb-4 flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center">
                    <ExternalLink className="w-4 h-4 text-green-600" />
                  </div>
                  Benefits & Perks
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {job.benefits.map((benefit, idx) => (
                    <div key={idx} className="flex items-center gap-3 p-3 bg-green-50 rounded-lg border border-green-100">
                      <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center flex-shrink-0">
                        <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                      <span className="text-sm text-gray-800">{benefit}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab !== "applicants" && activeTab !== "jobDetails" && (
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-8 text-center">
            <p className="text-gray-500">
              {tabs.find((t) => t.key === activeTab)?.label} content coming soon...
            </p>
          </div>
        )}
      </div>

      {/* Click outside handlers */}
      {(showStatusDropdown || showVisibilityDropdown) && (
        <div
          className="fixed inset-0 z-0"
          onClick={() => {
            setShowStatusDropdown(false);
            setShowVisibilityDropdown(false);
          }}
        />
      )}

      {/* Add Candidate Modal */}
      <AddExistingCandidateModal
        isOpen={showAddCandidateModal}
        onClose={() => setShowAddCandidateModal(false)}
        onSuccess={handleCandidateCreated}
        jobId={jobId}
        existingCandidateIds={job.applications.map((a) => a.candidate.id)}
      />
    </div>
  );
}
