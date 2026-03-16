"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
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

interface AIMatchScore {
  id: string;
  overallScore: number;
  overallLabel: string;
}

interface Application {
  id: string;
  status: string;
  source?: string;
  matchScore?: number;
  rejectedAtStage?: string;
  withdrawnAtStage?: string;
  createdAt: string;
  candidate: Candidate;
  aiMatchScore?: AIMatchScore;
  isGuest?: boolean;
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
  { key: "applicants", label: "Applicants" },
  { key: "jobAd", label: "Job ad" },
  { key: "jobDetails", label: "Job details" },
  { key: "interviews", label: "Interviews" },
];

import { getAvatarColor, getInitials } from "@/lib/shared-utils";

// AI Match score pill color (0-100 range)
const getMatchScorePillColor = (score: number) => {
  // Handle legacy 1-5 scores
  if (score >= 1 && score <= 5) {
    if (score >= 4) return "bg-[#059669] text-white";
    if (score >= 3) return "bg-[#10B981] text-white";
    if (score >= 2) return "bg-[#F59E0B] text-white";
    return "bg-[#EF4444] text-white";
  }
  // New 0-100 range
  if (score >= 85) return "bg-[#059669] text-white"; // Excellent
  if (score >= 70) return "bg-[#10B981] text-white"; // Good
  if (score >= 50) return "bg-[#F59E0B] text-white"; // Fair
  if (score >= 30) return "bg-[#F97316] text-white"; // Poor
  return "bg-[#EF4444] text-white"; // Weak
};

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
  const router = useRouter();
  const jobId = params?.id as string;

  const [activeTab, setActiveTab] = useState("applicants");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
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
  // Filter applications
  const filteredApplications =
    job?.applications.filter((app) => {
      if (statusFilter && app.status !== statusFilter) {
        return false;
      }
      if (searchQuery) {
        const searchName = app.candidate.fullName.toLowerCase();
        const query = searchQuery.toLowerCase();
        if (
          !searchName.includes(query) &&
          !app.candidate.email.toLowerCase().includes(query)
        ) {
          return false;
        }
      }
      return true;
    }) || [];

  // Format date like "Jun 17, 2025"
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  // Format date short like "Jun 18, 2025"
  const formatDateShort = (dateString: string) => {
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
      case "ACTIVE": return "bg-[#10B981]";
      case "DRAFT": return "bg-[#9CA3AF]";
      case "PAUSED": return "bg-[#F59E0B]";
      case "ARCHIVED": return "bg-[#EF4444]";
      default: return "bg-[#6B7280]";
    }
  };

  // Pipeline metrics - clickable boxes to filter applicants
  const getPipelineMetrics = () => {
    if (!job) return [];
    return [
      { key: "allActive", label: "All active", count: job.totalApplications, status: null },
      { key: "new", label: "New", count: job.pipeline.new, status: "NEW" },
      { key: "in_review", label: "In-review", count: job.pipeline.screening, status: "SCREENING" },
      { key: "interview", label: "Interview", count: job.pipeline.interview, status: "INTERVIEW" },
      { key: "offered", label: "Offered", count: job.pipeline.offer, status: "OFFER" },
      { key: "hired", label: "Hired", count: job.pipeline.hired, status: "HIRED" },
      { key: "withdrawn", label: "Withdrawn", count: job.pipeline.withdrawn || 0, status: "WITHDRAWN" },
      { key: "rejected", label: "Rejected", count: job.pipeline.rejected, status: "REJECTED" },
    ];
  };

  // Get status display text
  const getStatusDisplay = (status: string) => {
    switch (status) {
      case "NEW": return "New";
      case "SCREENING": return "In-Review";
      case "INTERVIEW": return "Interview";
      case "OFFER": return "Offered";
      case "HIRED": return "Hired";
      case "REJECTED": return "Rejected";
      case "WITHDRAWN": return "Withdrawn";
      default: return status;
    }
  };

  // Get source display text
  const getSourceDisplay = (source?: string) => {
    if (!source || source === "DIRECT") return "Direct Apply";
    if (source === "RECRUITER") return "Recruiter";
    return "Direct Apply"; // Default fallback
  };

  // Show skeleton while loading
  if (!jobData) {
    return <JobDetailSkeleton />;
  }

  if (error || !job) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[calc(100vh-56px)] gap-4">
        <div className="text-center">
          <Users className="w-12 h-12 text-[#D1D5DB] mx-auto mb-4" />
          <h2 className="text-lg font-semibold text-[#1F2937] mb-2">Job not found</h2>
          <p className="text-[#6B7280] mb-4">{error || "The job you're looking for doesn't exist."}</p>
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

  const pipelineMetrics = getPipelineMetrics();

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
        <div className="bg-[#DBEAFE] border-b border-[#93C5FD] px-6 py-4">
          <div className="flex items-start gap-4">
            <div className="p-2 bg-[#3B82F6] rounded-lg flex-shrink-0">
              <Clock className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1">
              <h3 className="text-base font-semibold text-[#1E40AF] mb-1">
                Awaiting Approval
              </h3>
              <p className="text-sm text-[#1E3A8A]">
                This job is pending approval from the hiring manager. Editing is locked until approval is granted or changes are requested.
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
                className="inline-flex items-center gap-1.5 mt-3 text-sm font-medium text-[#1E40AF] hover:text-[#1E3A8A] transition-colors"
              >
                View in Approvals
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="border-b border-[#E5E7EB] px-6 py-4">
        {/* Back Link */}
        <Link
          href="/dashboard/jobs"
          className="inline-flex items-center gap-1.5 text-sm text-[#6B7280] hover:text-[#1F2937] mb-3 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Jobs
        </Link>

        {/* Title Row */}
        <div className="flex items-start justify-between mb-3">
          <div>
            <h1 className="text-xl font-semibold text-[#1F2937] mb-1">{job.title}</h1>
            <div className="flex items-center gap-3">
              {/* Job Status - Dropdown only if not awaiting approval */}
              {isAwaitingApproval ? (
                <div className="flex items-center gap-1.5 text-sm text-[#1F2937]">
                  <span className={clsx("w-2 h-2 rounded-full", getJobStatusColor(job.status))}></span>
                  <span>{getJobStatusDisplay(job.status)}</span>
                </div>
              ) : (
                <div className="relative">
                  <button
                    onClick={() => setShowStatusDropdown(!showStatusDropdown)}
                    className="flex items-center gap-1.5 text-sm text-[#1F2937]"
                  >
                    <span className={clsx("w-2 h-2 rounded-full", getJobStatusColor(job.status))}></span>
                    <span>{getJobStatusDisplay(job.status)}</span>
                    <ChevronDown className="w-4 h-4 text-[#6B7280]" />
                  </button>
                  {showStatusDropdown && (
                    <div className="absolute top-full left-0 mt-1 w-36 bg-white border border-[#E5E7EB] rounded-lg shadow-lg z-10">
                      <div className="py-1">
                        {[
                          { value: "DRAFT", label: "Draft", color: "bg-[#9CA3AF]" },
                          { value: "ACTIVE", label: "Active", color: "bg-[#10B981]" },
                          { value: "PAUSED", label: "Paused", color: "bg-[#F59E0B]" },
                          { value: "ARCHIVED", label: "Closed", color: "bg-[#EF4444]" },
                        ]
                          // Don't allow changing to DRAFT if job has been published
                          .filter((status) => status.value !== "DRAFT" || job.status === "DRAFT")
                          .map((status) => (
                          <button
                            key={status.value}
                            onClick={() => updateJobStatus(status.value)}
                            className={clsx(
                              "w-full px-3 py-2 text-sm text-left text-[#1F2937] hover:bg-[#F3F4F6] flex items-center gap-2",
                              job.status === status.value && "bg-[#F3F4F6]"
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
                <span className="text-sm text-[#6B7280]">{formatVisibility(job.visibility)}</span>
              ) : (
                <div className="relative">
                  <button
                    onClick={() => setShowVisibilityDropdown(!showVisibilityDropdown)}
                    className="flex items-center gap-1 text-sm text-[#6B7280] hover:text-[#1F2937]"
                  >
                    <span>{formatVisibility(job.visibility)}</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  {showVisibilityDropdown && (
                    <div className="absolute top-full left-0 mt-1 w-32 bg-white border border-[#E5E7EB] rounded-lg shadow-lg z-10">
                      <div className="py-1">
                        {["PUBLIC", "PRIVATE", "INTERNAL"].map((vis) => (
                          <button
                            key={vis}
                            onClick={() => updateJobVisibility(vis)}
                            className={clsx(
                              "w-full px-3 py-2 text-sm text-left text-[#1F2937] hover:bg-[#F3F4F6]",
                              (job.visibility || "PRIVATE") === vis && "bg-[#F3F4F6]"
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
                className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-[#1F2937] border border-[#E5E7EB] rounded-md hover:bg-[#F3F4F6] transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                Add candidate
              </button>
              <button
                onClick={handleShare}
                className={clsx(
                  "flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-md transition-colors",
                  copied
                    ? "text-[#059669] bg-[#ECFDF5] border border-[#A7F3D0]"
                    : "text-[#1F2937] border border-[#E5E7EB] hover:bg-[#F3F4F6]"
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
        <div className="flex items-center gap-2 text-sm text-[#6B7280] mb-4">
          {job.location && (
            <>
              <span>{job.location}</span>
              <span>•</span>
            </>
          )}
          {formatSalary(job.salaryMin, job.salaryMax) && (
            <>
              <span className="font-medium text-[#059669]">{formatSalary(job.salaryMin, job.salaryMax)}</span>
              <span>•</span>
            </>
          )}
          <span>Created: {formatDate(job.createdAt)}</span>
          {/* Only show Careers Page Link for ACTIVE jobs that are visible */}
          {job.status === "ACTIVE" && (
            <>
              <span>•</span>
              <a
                href={jobPageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#2563EB] hover:underline"
              >
                Job Page Link
                <ExternalLink className="w-3 h-3" />
              </a>
            </>
          )}
        </div>

        {/* Pipeline Metrics - Clickable Boxes */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          {pipelineMetrics.map((metric) => (
            <button
              key={metric.key}
              onClick={() =>
                setStatusFilter(
                  statusFilter === metric.status ? null : metric.status
                )
              }
              className={clsx(
                "flex flex-col items-center px-6 py-3 min-w-[90px] rounded-lg border transition-all",
                statusFilter === metric.status
                  ? "border-[#1F2937] bg-[#F9FAFB]"
                  : "border-[#E5E7EB] hover:bg-[#F9FAFB]"
              )}
            >
              <span className="text-lg font-semibold text-[#1F2937]">
                {metric.count > 0 ? metric.count : "-"}
              </span>
              <span className="text-xs text-[#6B7280] mt-0.5">{metric.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tabs - SmartRecruiters Style with Green Underline */}
      <div className="border-b border-[#E5E7EB] px-6">
        <div className="flex items-center gap-8">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={clsx(
                "py-3 text-sm font-medium border-b-2 transition-colors -mb-[1px]",
                activeTab === tab.key
                  ? "border-[#10B981] text-[#1F2937]"
                  : "border-transparent text-[#6B7280] hover:text-[#1F2937]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {activeTab === "applicants" && (
          <>
            {/* Search Bar - Full Width */}
            <div className="mb-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search"
                  className="w-full h-10 pl-10 pr-3 rounded-md border border-[#E5E7EB] text-sm placeholder:text-[#9CA3AF] focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
                />
              </div>
            </div>

            {/* Results Info */}
            <div className="mb-4">
              <span className="text-sm text-[#6B7280]">
                Showing {filteredApplications.length} of {job.totalApplications} applicants
              </span>
            </div>

            {/* Applicants Table - SmartRecruiters Style */}
            {filteredApplications.length === 0 ? (
              <div className="text-center py-12 border border-[#E5E7EB] rounded-lg">
                <Users className="w-12 h-12 text-[#D1D5DB] mx-auto mb-4" />
                <h3 className="text-lg font-medium text-[#1F2937] mb-2">No applicants yet</h3>
                <p className="text-[#6B7280] mb-4">
                  {searchQuery || statusFilter
                    ? "Try adjusting your filters"
                    : "Add candidates or share this job to start receiving applications"}
                </p>
                {!searchQuery && !statusFilter && !isAwaitingApproval && job.status === "ACTIVE" && (
                  <button
                    onClick={() => setShowAddCandidateModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    Add Candidate
                  </button>
                )}
              </div>
            ) : (
              <div className="border border-[#E5E7EB] rounded-lg overflow-visible">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-white">
                      <th className="text-left px-4 py-3 text-xs font-medium text-[#6B7280]">
                        Applicant
                      </th>
                      <th className="text-left px-4 py-3 text-xs font-medium text-[#6B7280]">
                        <div className="flex items-center gap-1">
                          <span className="text-[#10B981]">+</span>
                          Match (AI)
                          <ChevronDown className="w-3.5 h-3.5" />
                        </div>
                      </th>
                      <th className="text-left px-4 py-3 text-xs font-medium text-[#6B7280]">
                        Source
                      </th>
                      <th className="text-left px-4 py-3 text-xs font-medium text-[#6B7280]">
                        Stage
                      </th>
                      <th className="text-left px-4 py-3 text-xs font-medium text-[#6B7280]">
                        Location
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredApplications.map((application, index) => (
                      <tr
                        key={application.id}
                        className="border-b border-[#E5E7EB] hover:bg-[#F0FDF4] cursor-pointer transition-colors"
                        onClick={() => {
                          // Guest applicants view their application details, not a candidate profile
                          if (application.isGuest) {
                            router.push(`/dashboard/jobs/${jobId}/applications/${application.id}`);
                          } else {
                            router.push(`/dashboard/jobs/${jobId}/applicants/${application.candidate.id}`);
                          }
                        }}
                      >
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-3">
                            {/* Avatar */}
                            <div
                              className={clsx(
                                "w-9 h-9 rounded-full text-white flex items-center justify-center text-sm font-semibold flex-shrink-0",
                                application.isGuest ? "bg-[#6B7280]" : getAvatarColor(application.candidate.id)
                              )}
                            >
                              {getInitials(application.candidate.fullName)}
                            </div>
                            {/* Name and Title */}
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-sm text-[#1F2937]">
                                  {application.candidate.fullName}
                                </span>
                                {application.isGuest ? (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                                    Unregistered
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-600 border border-emerald-100">
                                    Registered
                                  </span>
                                )}
                                {application.otherApplicationsCount && application.otherApplicationsCount > 0 && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-600 border border-blue-100">
                                    +{application.otherApplicationsCount} other job{application.otherApplicationsCount > 1 ? 's' : ''}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-[#6B7280] truncate">
                                {application.isGuest
                                  ? application.candidate.email
                                  : (application.candidate.currentTitle || "No title")}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          {/* AI Match Score Pill - SmartRecruiters Style */}
                          {application.matchScore ? (
                            <span
                              className={clsx(
                                "inline-flex items-center justify-center w-7 h-7 rounded text-sm font-semibold",
                                getMatchScorePillColor(application.matchScore)
                              )}
                            >
                              {application.matchScore}
                            </span>
                          ) : (
                            <span className="text-sm text-[#9CA3AF]">-</span>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <span className="text-sm text-[#1F2937]">
                            {getSourceDisplay(application.source)}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          {/* Visual Pipeline Stage Indicator with Labels */}
                          <div className="min-w-[200px]">
                            {/* Progress bars */}
                            <div className="flex items-center gap-0.5 mb-1">
                              {["NEW", "SCREENING", "INTERVIEW", "OFFER", "HIRED"].map((stage, idx) => {
                                const stageOrder = { NEW: 0, SCREENING: 1, INTERVIEW: 2, OFFER: 3, HIRED: 4 };
                                const isRejected = application.status === "REJECTED";
                                const isWithdrawn = application.status === "WITHDRAWN";

                                // Get the stage at which rejection happened (default to NEW if not set)
                                const rejectedAtStageIdx = isRejected
                                  ? (application.rejectedAtStage
                                      ? stageOrder[application.rejectedAtStage as keyof typeof stageOrder] ?? 0
                                      : 0) // Default to NEW (0) if rejectedAtStage is not set
                                  : -1;

                                // Get the stage at which withdrawal happened (default to NEW if not set)
                                const withdrawnAtStageIdx = isWithdrawn
                                  ? (application.withdrawnAtStage
                                      ? stageOrder[application.withdrawnAtStage as keyof typeof stageOrder] ?? 0
                                      : 0) // Default to NEW (0) if withdrawnAtStage is not set
                                  : -1;

                                const currentStageIdx = isRejected
                                  ? rejectedAtStageIdx
                                  : isWithdrawn
                                    ? withdrawnAtStageIdx
                                    : stageOrder[application.status as keyof typeof stageOrder] ?? 0;

                                // For rejected: green up to rejection stage, red at rejection stage, gray after
                                // For withdrawn: green up to withdrawal stage, yellow at withdrawal stage, gray after
                                // For normal: green up to current, gray after
                                const isBeforeRejection = isRejected && idx < rejectedAtStageIdx;
                                const isRejectionStage = isRejected && idx === rejectedAtStageIdx;
                                const isBeforeWithdrawal = isWithdrawn && idx < withdrawnAtStageIdx;
                                const isWithdrawalStage = isWithdrawn && idx === withdrawnAtStageIdx;
                                const isActive = !isRejected && !isWithdrawn && idx <= currentStageIdx;

                                return (
                                  <div
                                    key={stage}
                                    className={clsx(
                                      "h-1.5 flex-1 rounded-full",
                                      isRejectionStage ? "bg-[#EF4444]" :
                                      isBeforeRejection ? "bg-[#10B981]" :
                                      isWithdrawalStage ? "bg-[#F59E0B]" :
                                      isBeforeWithdrawal ? "bg-[#10B981]" :
                                      isActive ? "bg-[#10B981]" : "bg-[#E5E7EB]"
                                    )}
                                  />
                                );
                              })}
                            </div>
                            {/* Labels */}
                            <div className="flex items-center gap-0.5">
                              {[
                                { key: "NEW", label: "New" },
                                { key: "SCREENING", label: "Review" },
                                { key: "INTERVIEW", label: "Interview" },
                                { key: "OFFER", label: "Offered" },
                                { key: "HIRED", label: "Hired" },
                              ].map((stage, idx) => {
                                const stageOrder = { NEW: 0, SCREENING: 1, INTERVIEW: 2, OFFER: 3, HIRED: 4 };
                                const isRejected = application.status === "REJECTED";
                                const isWithdrawn = application.status === "WITHDRAWN";

                                // Get the stage at which rejection happened (default to NEW if not set)
                                const rejectedAtStageIdx = isRejected
                                  ? (application.rejectedAtStage
                                      ? stageOrder[application.rejectedAtStage as keyof typeof stageOrder] ?? 0
                                      : 0) // Default to NEW (0) if rejectedAtStage is not set
                                  : -1;

                                // Get the stage at which withdrawal happened (default to NEW if not set)
                                const withdrawnAtStageIdx = isWithdrawn
                                  ? (application.withdrawnAtStage
                                      ? stageOrder[application.withdrawnAtStage as keyof typeof stageOrder] ?? 0
                                      : 0) // Default to NEW (0) if withdrawnAtStage is not set
                                  : -1;

                                const currentStageIdx = isRejected
                                  ? rejectedAtStageIdx
                                  : isWithdrawn
                                    ? withdrawnAtStageIdx
                                    : stageOrder[application.status as keyof typeof stageOrder] ?? 0;

                                const isCurrentStage = idx === currentStageIdx;
                                const isRejectionStage = isRejected && idx === rejectedAtStageIdx;
                                const isWithdrawalStage = isWithdrawn && idx === withdrawnAtStageIdx;

                                return (
                                  <span
                                    key={stage.key}
                                    className={clsx(
                                      "flex-1 text-center text-[9px]",
                                      isRejectionStage ? "font-medium text-[#EF4444]" :
                                      isWithdrawalStage ? "font-medium text-[#F59E0B]" :
                                      isCurrentStage ? "font-medium text-[#1F2937]" : "text-[#9CA3AF]"
                                    )}
                                  >
                                    {isRejectionStage ? "Rejected" : isWithdrawalStage ? "Withdrawn" : stage.label}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div>
                            <div className="text-sm text-[#1F2937]">
                              {application.candidate.location?.split(",")[0] || "Unknown"}
                            </div>
                            <div className="text-xs text-[#6B7280]">
                              {application.candidate.location?.split(",").slice(1).join(",").trim() || ""}
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {activeTab === "jobDetails" && (
          <div className="max-w-4xl space-y-6">
            {/* Job Overview Card - Enhanced */}
            <div className="bg-gradient-to-br from-slate-50 to-blue-50 border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-[#1F2937] mb-5 flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Users className="w-4 h-4 text-primary" />
                </div>
                Job Overview
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                {job.department && (
                  <div className="bg-white rounded-lg p-4 border border-slate-100 shadow-sm">
                    <p className="text-xs text-[#6B7280] mb-1 uppercase tracking-wide">Department</p>
                    <p className="text-sm font-semibold text-[#1F2937]">{job.department}</p>
                  </div>
                )}
                {job.employmentType && (
                  <div className="bg-white rounded-lg p-4 border border-slate-100 shadow-sm">
                    <p className="text-xs text-[#6B7280] mb-1 uppercase tracking-wide">Type</p>
                    <p className="text-sm font-semibold text-[#1F2937]">
                      {job.employmentType.replace("_", "-")}
                    </p>
                  </div>
                )}
                {job.location && (
                  <div className="bg-white rounded-lg p-4 border border-slate-100 shadow-sm">
                    <p className="text-xs text-[#6B7280] mb-1 uppercase tracking-wide">Location</p>
                    <p className="text-sm font-semibold text-[#1F2937]">{job.location}</p>
                  </div>
                )}
                {(job.salaryMin || job.salaryMax) && (
                  <div className="bg-white rounded-lg p-4 border border-slate-100 shadow-sm">
                    <p className="text-xs text-[#6B7280] mb-1 uppercase tracking-wide">Salary</p>
                    <p className="text-sm font-semibold text-[#059669]">
                      {formatSalary(job.salaryMin, job.salaryMax)}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Description */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
              <h3 className="text-base font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center">
                  <Search className="w-4 h-4 text-amber-600" />
                </div>
                About the Role
              </h3>
              <p className="text-sm text-[#4B5563] leading-relaxed whitespace-pre-wrap">
                {job.description || "No description provided."}
              </p>
            </div>

            {/* Requirements */}
            {job.requirements && job.requirements.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                <h3 className="text-base font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
                    <Clock className="w-4 h-4 text-blue-600" />
                  </div>
                  Requirements
                </h3>
                <ul className="space-y-3">
                  {job.requirements.map((req, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 flex-shrink-0" />
                      <span className="text-sm text-[#4B5563]">{req}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Skills Section */}
            {((job.requiredSkills && job.requiredSkills.length > 0) || (job.preferredSkills && job.preferredSkills.length > 0)) && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                <h3 className="text-base font-semibold text-[#1F2937] mb-5 flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center">
                    <Users className="w-4 h-4 text-purple-600" />
                  </div>
                  Skills
                </h3>
                <div className="space-y-5">
                  {job.requiredSkills && job.requiredSkills.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-[#6B7280] uppercase tracking-wide mb-3">Required Skills</p>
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
                      <p className="text-xs font-medium text-[#6B7280] uppercase tracking-wide mb-3">Nice to Have</p>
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
                <h3 className="text-base font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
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
                      <span className="text-sm text-[#1F2937]">{benefit}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab !== "applicants" && activeTab !== "jobDetails" && (
          <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg p-8 text-center">
            <p className="text-[#6B7280]">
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
