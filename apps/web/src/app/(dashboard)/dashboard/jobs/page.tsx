"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { clsx } from "clsx";
import useSWR, { useSWRConfig } from "swr";
import {
  Search,
  ChevronDown,
  X,
  ExternalLink,
  Briefcase,
  Plus,
  Share2,
  Check,
  FileText,
  Trash2,
  Pencil,
  Loader2,
  Clock,
  AlertCircle,
  ArrowUpDown,
} from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { JobRowSkeleton } from "@/components/ui/Skeleton";
import SuccessModal from "@/components/modals/SuccessModal";
import { useUser } from "@/contexts/UserContext";

// Static filter options (status and jobStatus are fixed)
const staticFilterOptions = {
  status: ["Active", "Draft", "Closed", "On Hold"],
  jobStatus: ["Public", "Private", "Internal"],
};

// Map display values to API values
const statusDisplayToValue: Record<string, string> = {
  "Active": "ACTIVE",
  "Draft": "DRAFT",
  "Closed": "CLOSED",
  "On Hold": "ON_HOLD",
};

// Pipeline columns
const pipelineColumns = [
  { key: "new", label: "New" },
  { key: "screening", label: "Screening" },
  { key: "interview", label: "Interview" },
  { key: "offer", label: "Offered" },
  { key: "hired", label: "Hired" },
  { key: "rejected", label: "Rejected" },
];

// Job type from API
interface Job {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  employmentType: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  requirements: string[];
  benefits: string[];
  department: string | null;
  status: string;
  visibility: string;
  createdAt: string;
  publishedAt: string | null;
  createdBy: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  } | null;
  approvedBy: {
    id: string;
    fullName: string;
  } | null;
  pipeline: {
    new: number;
    screening: number;
    interview: number;
    offer: number;
    hired: number;
    rejected: number;
  };
  totalApplications: number;
}

type FilterKey = "status" | "department" | "location" | "jobStatus";

interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

interface JobsResponse {
  success: boolean;
  data: Job[];
  pagination?: PaginationInfo;
}

interface ApprovalData {
  id: string;
  status: string;
  job: {
    id: string;
    title: string;
  };
}

interface ApprovalsResponse {
  success: boolean;
  data: ApprovalData[];
}

const JOB_SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "title", label: "Title A to Z" },
  { value: "applicants", label: "Most applicants" },
] as const;
type JobSort = (typeof JOB_SORT_OPTIONS)[number]["value"];
const SEARCH_DEBOUNCE_MS = 300;

export default function JobsClient() {
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const { user, canApproveJobs } = useUser();
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<JobSort>("newest");
  const [activeFilters, setActiveFilters] = useState<Record<FilterKey, string[]>>({
    status: [],
    department: [],
    location: [],
    jobStatus: [],
  });
  const [copiedJobId, setCopiedJobId] = useState<string | null>(null);
  const [openFilter, setOpenFilter] = useState<FilterKey | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_LIMIT = 20;

  // Wait for typing to pause before asking the server
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // A new search, filter or sort starts again from page 1
  const filtersKey = JSON.stringify(activeFilters);
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, filtersKey, sortBy]);

  // Delete confirmation modal state
  const [deleteModalState, setDeleteModalState] = useState<{
    isOpen: boolean;
    jobId: string | null;
    jobTitle: string;
  }>({ isOpen: false, jobId: null, jobTitle: "" });
  const [isDeleting, setIsDeleting] = useState(false);

  // Modal state
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: "success" | "error" | "info";
  }>({ isOpen: false, title: "", message: "", type: "success" });

  // Build URL with query params
  const buildJobsUrl = () => {
    const params = new URLSearchParams();
    params.set("page", String(currentPage));
    params.set("limit", String(PAGE_LIMIT));
    if (debouncedSearch) params.append("search", debouncedSearch);
    if (sortBy !== "newest") params.append("sort", sortBy);
    if (activeFilters.status.length === 1) {
      const apiValue = statusDisplayToValue[activeFilters.status[0]] || activeFilters.status[0];
      params.append("status", apiValue);
    }
    if (activeFilters.department.length === 1) params.append("department", activeFilters.department[0]);
    return `/api/jobs?${params.toString()}`;
  };

  // SWR for instant data fetching with caching
  const { data: jobsData } = useSWR<JobsResponse>(buildJobsUrl(), {
    refreshInterval: 30000, // Refresh every 30 seconds
    dedupingInterval: 2000,
    keepPreviousData: true, // keep rows on screen while a new search loads
  });

  // Fetch pending approvals count
  const { data: approvalsData } = useSWR<ApprovalsResponse>("/api/jobs/approvals", {
    refreshInterval: 30000,
  });

  const jobs = useMemo(() => (jobsData?.success ? jobsData.data : []), [jobsData]);
  const jobsPagination = jobsData?.pagination;
  const pendingApprovalsCount = approvalsData?.success ? approvalsData.data.length : 0;

  // Get job IDs that have changes requested (MORE_INFO_REQUESTED status)
  const jobsWithChangesRequested = useMemo(() => {
    if (!approvalsData?.success) return new Set<string>();
    return new Set(
      approvalsData.data
        .filter((approval) => approval.status === "MORE_INFO_REQUESTED")
        .map((approval) => approval.job.id)
    );
  }, [approvalsData]);

  // Get job IDs that are awaiting approval (PENDING or REVISION_SUBMITTED - cannot be edited)
  const jobsAwaitingApproval = useMemo(() => {
    if (!approvalsData?.success) return new Set<string>();
    return new Set(
      approvalsData.data
        .filter((approval) => approval.status === "PENDING" || approval.status === "REVISION_SUBMITTED")
        .map((approval) => approval.job.id)
    );
  }, [approvalsData]);

  // Filter draft jobs - user-specific drafts that are not in approval workflow
  // Only show drafts that belong to current user and can be edited
  const draftJobs = useMemo(() => {
    return jobs.filter((job) => {
      if (job.status !== "DRAFT") return false;
      // Must belong to current user
      if (job.createdBy?.id !== user?.id) return false;
      // Exclude jobs that are awaiting approval - they appear in the main list
      if (jobsAwaitingApproval.has(job.id)) return false;
      return true;
    });
  }, [jobs, user?.id, jobsAwaitingApproval]);

  // Show modal helper
  const showModal = (title: string, message: string, type: "success" | "error" | "info" = "success") => {
    setModalState({ isOpen: true, title, message, type });
  };

  // Derive dynamic filter options from jobs data
  const filterOptions = useMemo(() => {
    const locations = [...new Set(jobs.map(j => j.location).filter(Boolean))] as string[];
    const departments = [...new Set(jobs.map(j => j.department).filter(Boolean))] as string[];

    return {
      status: staticFilterOptions.status,
      department: departments.sort(),
      location: locations.sort(),
      jobStatus: staticFilterOptions.jobStatus,
    };
  }, [jobs]);

  // Single-select filter - selecting a value replaces previous selection
  const selectFilter = (key: FilterKey, value: string) => {
    setActiveFilters((prev) => {
      // If already selected, deselect it
      if (prev[key].includes(value)) {
        return { ...prev, [key]: [] };
      }
      // Otherwise, select this value (replacing any previous)
      return { ...prev, [key]: [value] };
    });
    // Auto-close dropdown after selection
    setOpenFilter(null);
  };

  const clearFilter = (key: FilterKey, value: string) => {
    setActiveFilters((prev) => ({
      ...prev,
      [key]: prev[key].filter((v) => v !== value),
    }));
  };

  const clearAllFilters = () => {
    setActiveFilters({
      status: [],
      department: [],
      location: [],
      jobStatus: [],
    });
  };

  const hasActiveFilters = Object.values(activeFilters).some((arr) => arr.length > 0);

  // Client-side filtering for all filters
  const filteredJobs = jobs.filter((job) => {
    // Exclude DRAFT jobs from the main table - they go to the dedicated drafts page
    // Exception: Show DRAFT jobs that are in approval process (awaiting approval)
    if (job.status === "DRAFT" && !jobsAwaitingApproval.has(job.id)) {
      return false;
    }

    // Status filter - need to convert display value to API value
    if (activeFilters.status.length > 0) {
      const selectedStatusValue = statusDisplayToValue[activeFilters.status[0]] || activeFilters.status[0];
      if (job.status !== selectedStatusValue) {
        return false;
      }
    }
    // Department filter
    if (activeFilters.department.length > 0) {
      if (job.department !== activeFilters.department[0]) {
        return false;
      }
    }
    // Location filter
    if (activeFilters.location.length > 0) {
      if (job.location !== activeFilters.location[0]) {
        return false;
      }
    }
    // Job Status (visibility) filter
    if (activeFilters.jobStatus.length > 0) {
      const visibilityMap: Record<string, string> = {
        "Public": "PUBLIC",
        "Private": "PRIVATE",
        "Internal": "INTERNAL",
      };
      const selectedVisibility = visibilityMap[activeFilters.jobStatus[0]] || activeFilters.jobStatus[0];
      if (job.visibility !== selectedVisibility) {
        return false;
      }
    }
    return true;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case "ACTIVE":
        return "text-emerald-700";
      case "DRAFT":
        return "text-gray-500";
      case "CLOSED":
      case "ARCHIVED":
        return "text-primary-600";
      case "ON_HOLD":
      case "PAUSED":
        return "text-amber-500";
      default:
        return "text-gray-500";
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "-";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatStatus = (status: string) => {
    // Map internal status values to display names
    switch (status) {
      case "ACTIVE":
        return "Active";
      case "DRAFT":
        return "Draft";
      case "ARCHIVED":
        return "Closed";
      case "PAUSED":
        return "Paused";
      case "ON_HOLD":
        return "Paused";
      default:
        return status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " ");
    }
  };

  const getVisibilityStyle = (visibility: string) => {
    switch (visibility) {
      case "PUBLIC":
        return { bg: "bg-emerald-50", text: "text-emerald-700", label: "Public" };
      case "PRIVATE":
        return { bg: "bg-gray-100", text: "text-gray-500", label: "Private" };
      case "INTERNAL":
        return { bg: "bg-amber-100", text: "text-amber-800", label: "Internal" };
      default:
        return { bg: "bg-gray-100", text: "text-gray-500", label: visibility };
    }
  };

  // Careers app URL for job pages
  const careersBaseUrl = process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";

  const handleShareJob = async (jobId: string) => {
    const url = `${careersBaseUrl}/jobs/${jobId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedJobId(jobId);
      setTimeout(() => setCopiedJobId(null), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  // Check if a job can be deleted
  // Can delete: DRAFT or jobs in approval stages
  // Cannot delete: ACTIVE, PAUSED, ARCHIVED (need to keep track of applicants)
  const canDeleteJob = (job: Job) => {
    const isAwaitingApproval = jobsAwaitingApproval.has(job.id);
    const hasChangesRequested = jobsWithChangesRequested.has(job.id);
    return (
      job.status === "DRAFT" ||
      isAwaitingApproval ||
      hasChangesRequested
    );
  };

  // Open delete confirmation modal
  const openDeleteModal = (job: Job) => {
    setDeleteModalState({
      isOpen: true,
      jobId: job.id,
      jobTitle: job.title,
    });
  };

  // Close delete confirmation modal
  const closeDeleteModal = () => {
    setDeleteModalState({ isOpen: false, jobId: null, jobTitle: "" });
  };

  // Handle actual job deletion
  const handleDeleteJob = async () => {
    if (!deleteModalState.jobId) return;

    setIsDeleting(true);
    try {
      const res = await fetch(`/api/jobs/${deleteModalState.jobId}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (data.success) {
        // Close modal and show success
        closeDeleteModal();
        setModalState({
          isOpen: true,
          title: "Job Deleted",
          message: data.message || "Job has been deleted successfully.",
          type: "success",
        });
        // Refresh jobs list
        mutate(buildJobsUrl());
        mutate("/api/jobs/approvals");
      } else {
        setModalState({
          isOpen: true,
          title: "Delete Failed",
          message: data.error || "Failed to delete the job.",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error deleting job:", error);
      setModalState({
        isOpen: true,
        title: "Error",
        message: "An unexpected error occurred while deleting the job.",
        type: "error",
      });
    } finally {
      setIsDeleting(false);
      closeDeleteModal();
    }
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-white p-4 sm:p-6">
      {/* Header with Search and Create Button */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full flex-1 sm:w-auto sm:max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search jobs by title or description"
            aria-label="Search jobs"
            className="w-full h-10 pl-10 pr-3 rounded-md border border-gray-200 text-sm placeholder:text-gray-400 focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none transition-all"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-500">
          <ArrowUpDown className="w-4 h-4" aria-hidden="true" />
          <span className="sr-only">Sort jobs</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as JobSort)}
            className="h-10 rounded-md border border-gray-200 bg-white pl-3 pr-8 text-sm text-gray-700 focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
          >
            {JOB_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Link
            href="/dashboard/jobs/approvals"
            className={clsx(
              "whitespace-nowrap px-3 py-2 sm:px-4 border rounded-lg text-sm font-medium transition-colors flex items-center gap-2",
              pendingApprovalsCount > 0
                ? "border-amber-500 bg-amber-50 text-amber-800 hover:bg-amber-100"
                : "border-gray-200 text-gray-700 hover:bg-gray-100"
            )}
          >
            <Clock className="w-4 h-4" />
            Pending Approvals
            {pendingApprovalsCount > 0 && (
              <span className="ml-1 px-1.5 py-0.5 text-xs bg-amber-500 text-white rounded-full">
                {pendingApprovalsCount}
              </span>
            )}
          </Link>
          <Link
            href="/dashboard/jobs/drafts"
            className="whitespace-nowrap px-3 py-2 sm:px-4 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors flex items-center gap-2"
          >
            <FileText className="w-4 h-4" />
            Job Drafts
            {draftJobs.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 text-xs bg-amber-100 text-amber-800 rounded-full">
                {draftJobs.length}
              </span>
            )}
          </Link>
          <Link
            href="/dashboard/jobs/new"
            className="whitespace-nowrap px-3 py-2 sm:px-4 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary-hover transition-colors flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Create Job
          </Link>
        </div>
      </div>

      {/* Filter Chips */}
      <div className="flex items-center gap-2 mb-6 flex-wrap">
        {(Object.keys(filterOptions) as FilterKey[]).map((key) => (
          <div key={key} className="relative">
            <button
              onClick={() => setOpenFilter(openFilter === key ? null : key)}
              className={clsx(
                "flex items-center gap-1.5 px-3 py-1.5 text-sm border rounded-full transition-colors",
                activeFilters[key].length > 0
                  ? "bg-blue-100 border-blue-500 text-blue-800"
                  : "border-gray-200 text-gray-500 hover:bg-gray-100"
              )}
            >
              {activeFilters[key].length > 0 ? (
                <>
                  {activeFilters[key][0]}
                  <X
                    className="w-3.5 h-3.5 cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      clearFilter(key, activeFilters[key][0]);
                    }}
                  />
                </>
              ) : (
                <>
                  {key === "jobStatus" ? "Job Status" : key.charAt(0).toUpperCase() + key.slice(1)}
                  <ChevronDown className="w-4 h-4" />
                </>
              )}
            </button>

            {/* Dropdown - Single select */}
            {openFilter === key && (
              <div className="absolute top-full left-0 mt-1 w-48 bg-white border border-gray-200 rounded-lg shadow-lg z-10">
                <div className="py-1">
                  {filterOptions[key].map((option) => {
                    const isSelected = activeFilters[key].includes(option);
                    return (
                      <button
                        key={option}
                        onClick={() => selectFilter(key, option)}
                        className={clsx(
                          "w-full text-left px-3 py-2 text-sm transition-colors",
                          isSelected
                            ? "bg-blue-100 text-blue-800 font-medium"
                            : "text-gray-800 hover:bg-gray-100"
                        )}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ))}

        {/* Clear all */}
        {hasActiveFilters && (
          <button
            onClick={clearAllFilters}
            className="px-3 py-1.5 text-sm text-blue-600 hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      {/* Jobs Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-200 bg-white">
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">
                Jobs ({filteredJobs.length})
              </th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">
                Created By
              </th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">
                Approved By
              </th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">
                Department
              </th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">
                Visibility
              </th>
              {pipelineColumns.map((col) => (
                <th key={col.key} className="text-center px-3 py-3 text-xs font-medium text-gray-500">
                  {col.label}
                </th>
              ))}
              <th className="w-10 px-2 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {!jobsData ? (
              // Skeleton loading state
              <>
                <JobRowSkeleton />
                <JobRowSkeleton />
                <JobRowSkeleton />
                <JobRowSkeleton />
              </>
            ) : filteredJobs.length === 0 ? (
              <tr>
                <td colSpan={11}>
                  <EmptyState
                    icon={Briefcase}
                    title="No jobs found"
                    description={hasActiveFilters || debouncedSearch
                      ? "No jobs match your search or filters. Try something broader."
                      : "Get started by creating your first job posting to attract candidates."
                    }
                    actionLabel={hasActiveFilters || debouncedSearch ? "Clear search and filters" : "Create job"}
                    onAction={
                      hasActiveFilters || debouncedSearch
                        ? () => {
                            clearAllFilters();
                            setSearchQuery("");
                          }
                        : () => router.push("/dashboard/jobs/new")
                    }
                    actionIcon={hasActiveFilters || debouncedSearch ? undefined : Plus}
                  />
                </td>
              </tr>
            ) : (
            filteredJobs.map((job) => {
              const isDraft = job.status === "DRAFT";
              const hasChangesRequested = jobsWithChangesRequested.has(job.id);
              const isAwaitingApproval = jobsAwaitingApproval.has(job.id);
              // If awaiting approval, link to view page not edit. If draft with changes requested, go to edit
              const jobUrl = isDraft && !isAwaitingApproval ? `/dashboard/jobs/${job.id}/edit` : `/dashboard/jobs/${job.id}`;

              return (
              <tr
                key={job.id}
                className="border-b border-gray-200 hover:bg-gray-50"
              >
                {/* Job Info */}
                <td className="px-4 py-4">
                  <Link href={jobUrl} className="block">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-gray-800 hover:text-primary">
                        {job.title}
                      </p>
                      {isAwaitingApproval && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-800 rounded-full">
                          <Clock className="w-3 h-3" />
                          Awaiting Approval
                        </span>
                      )}
                      {hasChangesRequested && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-700 rounded-full">
                          <AlertCircle className="w-3 h-3" />
                          Changes Requested
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">{job.location || "Remote"}</p>
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className={clsx("flex items-center gap-1 text-xs", getStatusColor(job.status))}>
                        <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                        {formatStatus(job.status)}
                      </span>
                      <span className="text-xs text-gray-400">•</span>
                      <span className="text-xs text-gray-500">{job.department || "General"}</span>
                      <span className="text-xs text-gray-400">•</span>
                      <span className="text-xs text-gray-500">{formatDate(job.publishedAt || job.createdAt)}</span>
                    </div>
                  </Link>
                </td>

                {/* Recruiter/Creator */}
                <td className="px-4 py-4">
                  <span className="text-sm text-gray-800">{job.createdBy?.fullName || "-"}</span>
                </td>

                {/* Approved By */}
                <td className="px-4 py-4">
                  <span className="text-sm text-gray-800">
                    {job.approvedBy?.fullName || "-"}
                  </span>
                </td>

                {/* Department */}
                <td className="px-4 py-4">
                  <div className="text-sm text-gray-800">
                    {job.department || <span className="text-gray-400">-</span>}
                  </div>
                </td>

                {/* Visibility */}
                <td className="px-4 py-4">
                  {(() => {
                    const style = getVisibilityStyle(job.visibility);
                    return (
                      <span className={clsx("px-2 py-1 text-xs font-medium rounded-full", style.bg, style.text)}>
                        {style.label}
                      </span>
                    );
                  })()}
                </td>

                {/* Pipeline Numbers */}
                {pipelineColumns.map((col) => {
                  const count = job.pipeline[col.key as keyof typeof job.pipeline] || 0;
                  return (
                    <td key={col.key} className="px-3 py-4 text-center">
                      {isDraft ? (
                        <span className="text-sm text-gray-400">-</span>
                      ) : count > 0 ? (
                        <button className="inline-flex items-center gap-0.5 text-sm text-gray-800 hover:text-primary">
                          {count}
                          <ChevronDown className="w-3 h-3 text-gray-400" />
                        </button>
                      ) : (
                        <span className="text-sm text-gray-400">-</span>
                      )}
                    </td>
                  );
                })}

                {/* Actions */}
                <td className="px-2 py-4">
                  <div className="flex items-center gap-1">
                    {isDraft && !isAwaitingApproval ? (
                      <Link
                        href={`/dashboard/jobs/${job.id}/edit`}
                        className="p-1.5 hover:bg-gray-100 rounded text-gray-400 hover:text-gray-500"
                        title="Edit draft"
                      >
                        <Pencil className="w-4 h-4" />
                      </Link>
                    ) : isAwaitingApproval ? (
                      <Link
                        href={`/dashboard/jobs/${job.id}`}
                        className="p-1.5 hover:bg-gray-100 rounded text-gray-400 hover:text-gray-500"
                        title="View (Awaiting approval)"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </Link>
                    ) : (
                      <>
                        {job.visibility === "PUBLIC" && (
                          <a
                            href={`${careersBaseUrl}/jobs/${job.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 hover:bg-gray-100 rounded text-gray-400 hover:text-gray-500"
                            title="View on careers page"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                        <button
                          onClick={() => handleShareJob(job.id)}
                          className="p-1.5 hover:bg-gray-100 rounded text-gray-400 hover:text-gray-500"
                          title="Copy job link"
                        >
                          {copiedJobId === job.id ? (
                            <Check className="w-4 h-4 text-green-500" />
                          ) : (
                            <Share2 className="w-4 h-4" />
                          )}
                        </button>
                      </>
                    )}
                    {/* Delete button - only for hiring managers on deletable jobs */}
                    {canApproveJobs && canDeleteJob(job) && (
                      <button
                        onClick={() => openDeleteModal(job)}
                        className="p-1.5 hover:bg-primary-100 rounded text-gray-400 hover:text-primary-600"
                        title="Delete job"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
              );
            })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      {jobsPagination && jobsPagination.totalPages > 1 && (
        <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
          <div className="text-sm text-gray-500">
            Showing {((jobsPagination.page - 1) * jobsPagination.limit) + 1} to{" "}
            {Math.min(jobsPagination.page * jobsPagination.limit, jobsPagination.total)} of{" "}
            {jobsPagination.total} jobs
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={!jobsPagination.hasPrev}
              className="px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <span className="text-sm text-gray-500">
              Page {jobsPagination.page} of {jobsPagination.totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(jobsPagination.totalPages, p + 1))}
              disabled={!jobsPagination.hasNext}
              className="px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Click outside to close filter dropdown */}
      {openFilter && (
        <div
          className="fixed inset-0 z-0"
          onClick={() => setOpenFilter(null)}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteModalState.isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div
            className="fixed inset-0 bg-black/50 transition-opacity"
            onClick={closeDeleteModal}
          />
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="relative bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden">
              {/* Modal Header */}
              <div className="px-6 py-5 border-b border-gray-200">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary-100 rounded-lg">
                    <Trash2 className="w-5 h-5 text-primary-600" />
                  </div>
                  <h2 className="text-lg font-semibold text-gray-800">Delete Job</h2>
                </div>
              </div>

              {/* Modal Content */}
              <div className="px-6 py-5">
                <p className="text-sm text-gray-500">
                  Are you sure you want to delete{" "}
                  <span className="font-medium text-gray-800">&quot;{deleteModalState.jobTitle}&quot;</span>?
                  This action cannot be undone.
                </p>
              </div>

              {/* Modal Actions */}
              <div className="px-6 py-4 bg-gray-50 flex justify-end gap-3">
                <button
                  onClick={closeDeleteModal}
                  disabled={isDeleting}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteJob}
                  disabled={isDeleting}
                  className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Success/Error Modal */}
      <SuccessModal
        isOpen={modalState.isOpen}
        onClose={() => setModalState(prev => ({ ...prev, isOpen: false }))}
        title={modalState.title}
        message={modalState.message}
        type={modalState.type}
      />
    </div>
  );
}
