"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import useSWR, { useSWRConfig } from "swr";
import {
  ArrowLeft,
  FileText,
  Pencil,
  Send,
  Trash2,
  Loader2,
  Plus,
  MapPin,
  Building2,
  AlertCircle,
} from "lucide-react";
import SuccessModal from "@/components/modals/SuccessModal";
import { useUser } from "@/contexts/UserContext";

interface Job {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  employmentType: string;
  department: string | null;
  requirements: string[];
  benefits: string[];
  status: string;
  createdAt: string;
  createdBy: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  } | null;
}

interface JobsResponse {
  success: boolean;
  data: Job[];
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

interface DraftsClientProps {
  initialData?: JobsResponse | null;
}

export default function DraftsClient() {
  const { mutate } = useSWRConfig();
  const { user, isHiringManager } = useUser();
  const [deletingJobId, setDeletingJobId] = useState<string | null>(null);
  const [submittingJobId, setSubmittingJobId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: "success" | "error" | "info";
  }>({ isOpen: false, title: "", message: "", type: "success" });

  // Delete confirmation modal state
  const [deleteModalState, setDeleteModalState] = useState<{
    isOpen: boolean;
    jobId: string | null;
    jobTitle: string;
  }>({ isOpen: false, jobId: null, jobTitle: "" });

  // Fetch all jobs
  const { data: jobsData, isLoading } = useSWR<JobsResponse>("/api/jobs", {
    refreshInterval: 30000,
  });

  // Fetch approvals to check for changes requested
  const { data: approvalsData } = useSWR<ApprovalsResponse>("/api/jobs/approvals", {
    refreshInterval: 30000,
  });

  const jobs = jobsData?.success ? jobsData.data : [];

  // Get job IDs that have changes requested (MORE_INFO_REQUESTED status)
  const jobsWithChangesRequested = useMemo(() => {
    if (!approvalsData?.success) return new Set<string>();
    return new Set(
      approvalsData.data
        .filter((approval) => approval.status === "MORE_INFO_REQUESTED")
        .map((approval) => approval.job.id)
    );
  }, [approvalsData]);

  // Get job IDs that are awaiting approval (PENDING or REVISION_SUBMITTED)
  const jobsAwaitingApproval = useMemo(() => {
    if (!approvalsData?.success) return new Set<string>();
    return new Set(
      approvalsData.data
        .filter((approval) => approval.status === "PENDING" || approval.status === "REVISION_SUBMITTED")
        .map((approval) => approval.job.id)
    );
  }, [approvalsData]);

  // Filter draft jobs - only show drafts that belong to the current user
  // Exclude jobs that are awaiting approval (PENDING or REVISION_SUBMITTED)
  const draftJobs = useMemo(() => {
    return jobs.filter((job) => {
      // Must be a DRAFT
      if (job.status !== "DRAFT") return false;
      // Must belong to current user
      if (job.createdBy?.id !== user?.id) return false;
      // Exclude jobs that are awaiting approval - they appear in the main list
      if (jobsAwaitingApproval.has(job.id)) return false;
      return true;
    });
  }, [jobs, user?.id, jobsAwaitingApproval]);

  // Check if a draft job has all required fields filled
  const isDraftComplete = (job: Job): boolean => {
    return !!(
      job.title?.trim() &&
      job.department?.trim() &&
      job.location?.trim() &&
      job.employmentType?.trim() &&
      job.description?.trim() &&
      job.requirements?.length > 0 &&
      job.benefits?.length > 0
    );
  };

  // Show modal helper
  const showModal = (title: string, message: string, type: "success" | "error" | "info" = "success") => {
    setModalState({ isOpen: true, title, message, type });
  };

  // Open delete confirmation modal
  const openDeleteModal = (jobId: string, jobTitle: string) => {
    setDeleteModalState({
      isOpen: true,
      jobId,
      jobTitle: jobTitle || "Untitled Job",
    });
  };

  // Close delete confirmation modal
  const closeDeleteModal = () => {
    setDeleteModalState({ isOpen: false, jobId: null, jobTitle: "" });
  };

  // Handle delete draft job
  const handleDeleteDraft = async () => {
    if (!deleteModalState.jobId) return;

    setDeletingJobId(deleteModalState.jobId);
    closeDeleteModal();

    try {
      const response = await fetch(`/api/jobs/${deleteModalState.jobId}`, {
        method: "DELETE",
      });

      if (response.ok) {
        mutate("/api/jobs");
        showModal("Draft Deleted", "The draft job has been deleted.", "success");
      } else {
        const data = await response.json();
        showModal("Delete Failed", data.error || "Failed to delete the draft. Please try again.", "error");
      }
    } catch (error) {
      console.error("Error deleting draft:", error);
      showModal("Delete Failed", "Failed to delete the draft. Please try again.", "error");
    } finally {
      setDeletingJobId(null);
    }
  };

  // Handle submit draft for approval (or publish directly for hiring managers)
  const handleSubmitOrPublish = async (jobId: string) => {
    setSubmittingJobId(jobId);
    try {
      // Hiring managers publish directly, others submit for approval
      const action = isHiringManager ? "publish" : "submit";

      const response = await fetch(`/api/jobs/${jobId}/approval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      const result = await response.json();

      if (response.ok && result.success) {
        mutate("/api/jobs");
        mutate("/api/jobs/approvals");

        if (isHiringManager) {
          showModal(
            "Job Published",
            "Your job has been published and is now live.",
            "success"
          );
        } else {
          showModal(
            "Submitted for Approval",
            "Your job has been submitted for approval. The hiring manager will review it shortly.",
            "success"
          );
        }
      } else {
        showModal(
          isHiringManager ? "Publish Failed" : "Submission Failed",
          result.error || `Failed to ${isHiringManager ? "publish" : "submit for approval"}. Please try again.`,
          "error"
        );
      }
    } catch (error) {
      console.error("Error:", error);
      showModal(
        isHiringManager ? "Publish Failed" : "Submission Failed",
        `Failed to ${isHiringManager ? "publish" : "submit for approval"}. Please try again.`,
        "error"
      );
    } finally {
      setSubmittingJobId(null);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  if (isLoading) {
    return (
      <div className="p-6 bg-white min-h-[calc(100vh-56px)]">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-[#F3F4F6] rounded w-48" />
          <div className="h-4 bg-[#F3F4F6] rounded w-96" />
          <div className="space-y-3 mt-8">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 bg-[#F3F4F6] rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 bg-white min-h-[calc(100vh-56px)]">
      {/* Header */}
      <div className="mb-6">
        <Link
          href="/dashboard/jobs"
          className="inline-flex items-center gap-1.5 text-sm text-[#6B7280] hover:text-[#1F2937] mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Jobs
        </Link>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#1F2937]">Job Drafts</h1>
            <p className="text-[#6B7280] mt-1">
              {draftJobs.length} draft{draftJobs.length !== 1 ? "s" : ""} saved
            </p>
          </div>
          <Link
            href="/dashboard/jobs/new"
            className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary-hover transition-colors flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Create New Job
          </Link>
        </div>
      </div>

      {/* Drafts List */}
      {draftJobs.length === 0 ? (
        <div className="text-center py-16 border border-[#E5E7EB] rounded-lg bg-[#F9FAFB]">
          <div className="w-16 h-16 bg-[#FEF3C7] rounded-full flex items-center justify-center mx-auto mb-4">
            <FileText className="w-8 h-8 text-[#92400E]" />
          </div>
          <h3 className="text-lg font-semibold text-[#1F2937] mb-2">No drafts yet</h3>
          <p className="text-[#6B7280] mb-4">Create a new job and save it as a draft to see it here.</p>
          <Link
            href="/dashboard/jobs/new"
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary-hover transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create New Job
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {draftJobs.map((job) => {
            const isComplete = isDraftComplete(job);
            const hasChangesRequested = jobsWithChangesRequested.has(job.id);

            return (
              <div
                key={job.id}
                className="border border-[#E5E7EB] rounded-lg p-4 hover:bg-[#F9FAFB] transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Link
                        href={`/dashboard/jobs/${job.id}/edit`}
                        className="text-base font-semibold text-[#1F2937] hover:text-primary"
                      >
                        {job.title || "Untitled Job"}
                      </Link>
                      {hasChangesRequested && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-[#FEF3C7] text-[#B45309] rounded-full">
                          <AlertCircle className="w-3 h-3" />
                          Changes Requested
                        </span>
                      )}
                      {!isComplete && (
                        <span className="inline-flex items-center px-2 py-0.5 text-xs font-medium bg-[#F3F4F6] text-[#6B7280] rounded-full">
                          Incomplete
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-4 text-sm text-[#6B7280]">
                      {job.department && (
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5" />
                          {job.department}
                        </span>
                      )}
                      {job.location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {job.location}
                        </span>
                      )}
                      <span>Created {formatDate(job.createdAt)}</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 ml-4">
                    <Link
                      href={`/dashboard/jobs/${job.id}/edit`}
                      className="px-3 py-1.5 text-sm font-medium text-[#374151] bg-white border border-[#E5E7EB] rounded-lg hover:bg-[#F3F4F6] transition-colors flex items-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </Link>
                    <button
                      onClick={() => handleSubmitOrPublish(job.id)}
                      disabled={!isComplete || submittingJobId === job.id}
                      className={clsx(
                        "px-3 py-1.5 text-sm font-medium rounded-lg transition-colors flex items-center gap-1.5",
                        isComplete
                          ? "bg-[#059669] text-white hover:bg-[#047857]"
                          : "bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed"
                      )}
                      title={isComplete
                        ? (isHiringManager ? "Publish this job" : "Submit for approval")
                        : "Complete all required fields to submit"}
                    >
                      {submittingJobId === job.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      {isHiringManager ? "Publish" : "Submit"}
                    </button>
                    <button
                      onClick={() => openDeleteModal(job.id, job.title)}
                      disabled={deletingJobId === job.id}
                      className="px-3 py-1.5 text-sm font-medium text-[#DC2626] bg-white border border-[#FEE2E2] rounded-lg hover:bg-[#FEF2F2] transition-colors flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {deletingJobId === job.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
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
              <div className="px-6 py-5 border-b border-[#E5E7EB]">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-[#FEE2E2] rounded-lg">
                    <Trash2 className="w-5 h-5 text-[#DC2626]" />
                  </div>
                  <h2 className="text-lg font-semibold text-[#1F2937]">Delete Draft</h2>
                </div>
              </div>

              {/* Modal Content */}
              <div className="px-6 py-5">
                <p className="text-sm text-[#6B7280]">
                  Are you sure you want to delete{" "}
                  <span className="font-medium text-[#1F2937]">&quot;{deleteModalState.jobTitle}&quot;</span>?
                  This action cannot be undone.
                </p>
              </div>

              {/* Modal Actions */}
              <div className="px-6 py-4 bg-[#F9FAFB] flex justify-end gap-3">
                <button
                  onClick={closeDeleteModal}
                  className="px-4 py-2 text-sm font-medium text-[#374151] bg-white border border-[#E5E7EB] rounded-lg hover:bg-[#F3F4F6] transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteDraft}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors flex items-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Success/Error Modal */}
      <SuccessModal
        isOpen={modalState.isOpen}
        onClose={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
        title={modalState.title}
        message={modalState.message}
        type={modalState.type}
      />
    </div>
  );
}
