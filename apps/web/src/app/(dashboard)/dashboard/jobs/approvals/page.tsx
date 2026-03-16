"use client";

import { useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import useSWR, { useSWRConfig } from "swr";
import {
  ArrowLeft,
  Clock,
  CheckCircle,
  XCircle,
  MessageSquare,
  Send,
  Loader2,
  Briefcase,
  MapPin,
  Building2,
  DollarSign,
  FileText,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Eye,
  Pencil,
} from "lucide-react";
import SuccessModal from "@/components/modals/SuccessModal";
import { useUser } from "@/contexts/UserContext";

interface Comment {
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
  channels: string[];
  job: {
    id: string;
    title: string;
    department: string | null;
    location: string | null;
    employmentType: string;
    description: string | null;
    requirements: string[];
    requiredSkills: string[];
    preferredSkills: string[];
    benefits: string[];
    salaryMin: number | null;
    salaryMax: number | null;
    salaryCurrency: string | null;
    status: string;
    visibility: string;
    createdAt: string;
  };
  requestedBy: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl: string | null;
    role: string;
  };
  comments: Comment[];
}

interface ApprovalsResponse {
  success: boolean;
  data: ApprovalRequest[];
}

export default function ApprovalsClient() {
  const { mutate } = useSWRConfig();
  const { isHiringManager } = useUser();
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [commentText, setCommentText] = useState<Record<string, string>>({});
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: "success" | "error" | "info";
  }>({ isOpen: false, title: "", message: "", type: "success" });

  const { data: approvalsData, isLoading } = useSWR<ApprovalsResponse>(
    "/api/jobs/approvals",
    { refreshInterval: 30000 }
  );

  const approvals = approvalsData?.success ? approvalsData.data : [];

  const showModal = (title: string, message: string, type: "success" | "error" | "info" = "success") => {
    setModalState({ isOpen: true, title, message, type });
  };

  const handleAction = async (
    jobId: string,
    action: "approve" | "reject" | "request_info",
    comment?: string
  ) => {
    setActionInProgress(`${jobId}-${action}`);

    try {
      const response = await fetch(`/api/jobs/${jobId}/approval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, comment }),
      });

      const result = await response.json();

      if (response.ok && result.success) {
        mutate("/api/jobs/approvals");
        mutate((key: string) => key?.startsWith("/api/jobs"), undefined, { revalidate: true });

        const messages = {
          approve: { title: "Job Approved", message: "The job has been approved and is now live." },
          reject: { title: "Job Rejected", message: "The job has been rejected. The recruiter will be notified." },
          request_info: { title: "Information Requested", message: "Your request for more information has been sent to the recruiter." },
        };

        showModal(messages[action].title, messages[action].message, action === "reject" ? "info" : "success");
        setCommentText((prev) => ({ ...prev, [jobId]: "" }));
      } else {
        showModal("Action Failed", result.error || "Failed to process action. Please try again.", "error");
      }
    } catch (error) {
      console.error("Error processing action:", error);
      showModal("Action Failed", "Failed to process action. Please try again.", "error");
    } finally {
      setActionInProgress(null);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const formatSalary = (min?: number | null, max?: number | null) => {
    if (!min && !max) return null;
    const formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "SAR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
    if (min && max) return `${formatter.format(min)} - ${formatter.format(max)}`;
    if (min) return `From ${formatter.format(min)}`;
    if (max) return `Up to ${formatter.format(max)}`;
    return null;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "PENDING":
        return { bg: "bg-[#FEF3C7]", text: "text-[#92400E]", label: "Pending Review" };
      case "MORE_INFO_REQUESTED":
        return { bg: "bg-[#DBEAFE]", text: "text-[#1E40AF]", label: "Info Requested" };
      case "REVISION_SUBMITTED":
        return { bg: "bg-[#E0E7FF]", text: "text-[#4338CA]", label: "Revision Submitted" };
      default:
        return { bg: "bg-[#F3F4F6]", text: "text-[#6B7280]", label: status };
    }
  };

  const getActionIcon = (actionType: string) => {
    switch (actionType) {
      case "submit":
        return <Send className="w-3 h-3" />;
      case "request_info":
        return <MessageSquare className="w-3 h-3" />;
      case "provide_info":
        return <FileText className="w-3 h-3" />;
      case "approval_note":
        return <CheckCircle className="w-3 h-3" />;
      case "rejection_note":
        return <XCircle className="w-3 h-3" />;
      default:
        return <MessageSquare className="w-3 h-3" />;
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 bg-white min-h-[calc(100vh-56px)]">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-[#F3F4F6] rounded w-48" />
          <div className="h-4 bg-[#F3F4F6] rounded w-96" />
          <div className="space-y-3 mt-8">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 bg-[#F3F4F6] rounded-lg" />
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
        <h1 className="text-2xl font-bold text-[#1F2937]">
          {isHiringManager ? "Pending Approvals" : "My Submissions"}
        </h1>
        <p className="text-[#6B7280] mt-1">
          {isHiringManager
            ? "Review and approve job postings submitted by recruiters"
            : "Track the status of your job submissions awaiting approval"}
        </p>
      </div>

      {/* Approvals List */}
      {approvals.length === 0 ? (
        <div className="text-center py-16 border border-[#E5E7EB] rounded-lg bg-[#F9FAFB]">
          <div className="w-16 h-16 bg-[#ECFDF5] rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-8 h-8 text-[#059669]" />
          </div>
          <h3 className="text-lg font-semibold text-[#1F2937] mb-2">All caught up!</h3>
          <p className="text-[#6B7280]">There are no pending job approvals at this time.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {approvals.map((approval) => {
            const isExpanded = expandedJobId === approval.job.id;
            const statusBadge = getStatusBadge(approval.status);

            return (
              <div
                key={approval.id}
                className="border border-[#E5E7EB] rounded-lg overflow-hidden bg-white"
              >
                {/* Card Header */}
                <div
                  className="p-4 cursor-pointer hover:bg-[#F9FAFB]"
                  onClick={() => setExpandedJobId(isExpanded ? null : approval.job.id)}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-lg font-semibold text-[#1F2937]">{approval.job.title}</h3>
                        <span className={clsx("px-2 py-0.5 text-xs font-medium rounded-full", statusBadge.bg, statusBadge.text)}>
                          {statusBadge.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-[#6B7280]">
                        {approval.job.department && (
                          <span className="flex items-center gap-1">
                            <Building2 className="w-4 h-4" />
                            {approval.job.department}
                          </span>
                        )}
                        {approval.job.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-4 h-4" />
                            {approval.job.location}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          Submitted {formatDate(approval.createdAt)}
                        </span>
                      </div>
                      <div className="mt-2 text-sm text-[#6B7280]">
                        Requested by: <span className="font-medium text-[#1F2937]">{approval.requestedBy.fullName}</span>
                      </div>
                    </div>
                    <button className="p-2 hover:bg-[#F3F4F6] rounded-lg">
                      {isExpanded ? (
                        <ChevronUp className="w-5 h-5 text-[#6B7280]" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-[#6B7280]" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded Content */}
                {isExpanded && (
                  <div className="border-t border-[#E5E7EB]">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 p-6">
                      {/* Job Details */}
                      <div className="space-y-4">
                        <h4 className="font-semibold text-[#1F2937] flex items-center gap-2">
                          <Briefcase className="w-4 h-4" />
                          Job Details
                        </h4>

                        <div className="bg-[#F9FAFB] rounded-lg p-4 space-y-3">
                          <div className="grid grid-cols-2 gap-3 text-sm">
                            <div>
                              <span className="text-[#6B7280]">Employment Type</span>
                              <p className="font-medium text-[#1F2937]">{approval.job.employmentType.replace(/_/g, " ")}</p>
                            </div>
                            <div>
                              <span className="text-[#6B7280]">Visibility</span>
                              <p className="font-medium text-[#1F2937]">{approval.job.visibility}</p>
                            </div>
                            {formatSalary(approval.job.salaryMin, approval.job.salaryMax) && (
                              <div className="col-span-2">
                                <span className="text-[#6B7280]">Salary Range</span>
                                <p className="font-medium text-[#059669] flex items-center gap-1">
                                  <DollarSign className="w-4 h-4" />
                                  {formatSalary(approval.job.salaryMin, approval.job.salaryMax)}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        {approval.job.description && (
                          <div>
                            <h5 className="text-sm font-medium text-[#374151] mb-1">Description</h5>
                            <p className="text-sm text-[#6B7280] line-clamp-4">{approval.job.description}</p>
                          </div>
                        )}

                        {approval.job.requirements.length > 0 && (
                          <div>
                            <h5 className="text-sm font-medium text-[#374151] mb-1">Requirements</h5>
                            <ul className="text-sm text-[#6B7280] list-disc list-inside space-y-0.5">
                              {approval.job.requirements.map((req, i) => (
                                <li key={i}>{req}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {approval.job.requiredSkills.length > 0 && (
                          <div>
                            <h5 className="text-sm font-medium text-[#374151] mb-1">Required Skills</h5>
                            <div className="flex flex-wrap gap-1.5">
                              {approval.job.requiredSkills.map((skill, i) => (
                                <span
                                  key={i}
                                  className="px-2 py-0.5 text-xs font-medium rounded-full bg-[#DBEAFE] text-[#1E40AF]"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {approval.job.preferredSkills.length > 0 && (
                          <div>
                            <h5 className="text-sm font-medium text-[#374151] mb-1">Preferred Skills</h5>
                            <div className="flex flex-wrap gap-1.5">
                              {approval.job.preferredSkills.map((skill, i) => (
                                <span
                                  key={i}
                                  className="px-2 py-0.5 text-xs font-medium rounded-full bg-[#E0E7FF] text-[#4338CA]"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {approval.job.benefits.length > 0 && (
                          <div>
                            <h5 className="text-sm font-medium text-[#374151] mb-1">Benefits</h5>
                            <ul className="text-sm text-[#6B7280] list-disc list-inside space-y-0.5">
                              {approval.job.benefits.map((benefit, i) => (
                                <li key={i}>{benefit}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* Comments & Actions */}
                      <div className="space-y-4">
                        {/* Comments Thread */}
                        {approval.comments.length > 0 && (
                          <div>
                            <h4 className="font-semibold text-[#1F2937] flex items-center gap-2 mb-3">
                              <MessageSquare className="w-4 h-4" />
                              Discussion ({approval.comments.length})
                            </h4>
                            <div className="space-y-3 max-h-48 overflow-y-auto">
                              {approval.comments.map((comment) => (
                                <div key={comment.id} className="bg-[#F9FAFB] rounded-lg p-3">
                                  <div className="flex items-center gap-2 mb-1">
                                    <span className="text-xs px-1.5 py-0.5 bg-white rounded border border-[#E5E7EB] text-[#6B7280] flex items-center gap-1">
                                      {getActionIcon(comment.actionType)}
                                      {comment.actionType === "request_info" ? "Requested" : comment.actionType === "provide_info" ? "Provided" : comment.actionType.replace(/_/g, " ")}
                                    </span>
                                    <span className="text-xs text-[#9CA3AF]">{formatDate(comment.createdAt)}</span>
                                  </div>
                                  <p className="text-sm text-[#1F2937]">{comment.content}</p>
                                  <p className="text-xs text-[#6B7280] mt-1">— {comment.user.fullName}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {isHiringManager ? (
                          <>
                            {/* Add Comment - Only for Hiring Managers */}
                            <div>
                              <label className="block text-sm font-medium text-[#374151] mb-1.5">
                                Add Comment (Optional)
                              </label>
                              <textarea
                                value={commentText[approval.job.id] || ""}
                                onChange={(e) =>
                                  setCommentText((prev) => ({ ...prev, [approval.job.id]: e.target.value }))
                                }
                                placeholder="Add a comment for the recruiter..."
                                className="w-full h-20 px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm placeholder:text-[#9CA3AF] focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none"
                              />
                            </div>

                            {/* Action Buttons - Only for Hiring Managers */}
                            <div className="flex items-center gap-2">
                              {/* Approve button - only show for PENDING or REVISION_SUBMITTED status */}
                              {(approval.status === "PENDING" || approval.status === "REVISION_SUBMITTED") && (
                                <button
                                  onClick={() => handleAction(approval.job.id, "approve", commentText[approval.job.id])}
                                  disabled={actionInProgress !== null}
                                  className={clsx(
                                    "flex-1 flex items-center justify-center gap-2 h-10 rounded-lg font-medium text-sm transition-colors",
                                    actionInProgress === `${approval.job.id}-approve`
                                      ? "bg-[#D1FAE5] text-[#059669]"
                                      : "bg-[#059669] text-white hover:bg-[#047857]",
                                    actionInProgress !== null && actionInProgress !== `${approval.job.id}-approve` && "opacity-50 cursor-not-allowed"
                                  )}
                                >
                                  {actionInProgress === `${approval.job.id}-approve` ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <CheckCircle className="w-4 h-4" />
                                  )}
                                  Approve
                                </button>
                              )}

                              <button
                                onClick={() => handleAction(approval.job.id, "request_info", commentText[approval.job.id])}
                                disabled={actionInProgress !== null || !commentText[approval.job.id]?.trim()}
                                className={clsx(
                                  "flex-1 flex items-center justify-center gap-2 h-10 rounded-lg font-medium text-sm transition-colors border",
                                  actionInProgress === `${approval.job.id}-request_info`
                                    ? "bg-[#DBEAFE] border-[#3B82F6] text-[#1E40AF]"
                                    : "border-[#3B82F6] text-[#3B82F6] hover:bg-[#EFF6FF]",
                                  (actionInProgress !== null && actionInProgress !== `${approval.job.id}-request_info`) || !commentText[approval.job.id]?.trim()
                                    ? "opacity-50 cursor-not-allowed"
                                    : ""
                                )}
                                title={!commentText[approval.job.id]?.trim() ? "Please add a comment to request info" : ""}
                              >
                                {actionInProgress === `${approval.job.id}-request_info` ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <AlertCircle className="w-4 h-4" />
                                )}
                                Request Info
                              </button>

                              <button
                                onClick={() => handleAction(approval.job.id, "reject", commentText[approval.job.id])}
                                disabled={actionInProgress !== null}
                                className={clsx(
                                  "flex-1 flex items-center justify-center gap-2 h-10 rounded-lg font-medium text-sm transition-colors border",
                                  actionInProgress === `${approval.job.id}-reject`
                                    ? "bg-[#FEE2E2] border-[#DC2626] text-[#DC2626]"
                                    : "border-[#DC2626] text-[#DC2626] hover:bg-[#FEF2F2]",
                                  actionInProgress !== null && actionInProgress !== `${approval.job.id}-reject` && "opacity-50 cursor-not-allowed"
                                )}
                              >
                                {actionInProgress === `${approval.job.id}-reject` ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <XCircle className="w-4 h-4" />
                                )}
                                Reject
                              </button>

                              <Link
                                href={`/dashboard/jobs/${approval.job.id}/edit`}
                                className="flex-1 flex items-center justify-center gap-2 h-10 rounded-lg font-medium text-sm transition-colors border border-[#6B7280] text-[#6B7280] hover:bg-[#F3F4F6]"
                              >
                                <Pencil className="w-4 h-4" />
                                Edit Job
                              </Link>
                            </div>
                          </>
                        ) : (
                          /* Recruiter View - Unified status display */
                          <div className="space-y-3">
                            {/* PENDING Status */}
                            {approval.status === "PENDING" && (
                              <div className="rounded-xl border border-[#FDE68A] bg-gradient-to-br from-[#FFFBEB] to-[#FEF3C7] p-4">
                                <div className="flex items-start gap-3">
                                  <div className="w-10 h-10 rounded-full bg-[#F59E0B]/10 flex items-center justify-center flex-shrink-0">
                                    <Clock className="w-5 h-5 text-[#F59E0B]" />
                                  </div>
                                  <div>
                                    <h4 className="text-sm font-semibold text-[#92400E]">Awaiting Review</h4>
                                    <p className="text-sm text-[#B45309] mt-0.5">
                                      Your submission is pending review by the hiring manager.
                                    </p>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* MORE_INFO_REQUESTED Status */}
                            {approval.status === "MORE_INFO_REQUESTED" && (
                              <>
                                <div className="rounded-xl border border-[#FDBA74] bg-gradient-to-br from-[#FFF7ED] to-[#FFEDD5] p-4">
                                  <div className="flex items-start gap-3">
                                    <div className="w-10 h-10 rounded-full bg-[#F97316]/10 flex items-center justify-center flex-shrink-0">
                                      <AlertCircle className="w-5 h-5 text-[#F97316]" />
                                    </div>
                                    <div>
                                      <h4 className="text-sm font-semibold text-[#9A3412]">Changes Requested</h4>
                                      <p className="text-sm text-[#C2410C] mt-0.5">
                                        The hiring manager has requested additional information. Please update your draft and resubmit.
                                      </p>
                                    </div>
                                  </div>
                                </div>
                                <Link
                                  href={`/dashboard/jobs/${approval.job.id}/edit`}
                                  className="flex items-center justify-center gap-2 h-11 rounded-lg font-medium text-sm transition-colors bg-[#F97316] text-white hover:bg-[#EA580C] w-full shadow-sm"
                                >
                                  <Pencil className="w-4 h-4" />
                                  Edit Draft & Respond
                                </Link>
                              </>
                            )}

                            {/* REVISION_SUBMITTED Status */}
                            {approval.status === "REVISION_SUBMITTED" && (
                              <div className="rounded-xl border border-[#A5B4FC] bg-gradient-to-br from-[#EEF2FF] to-[#E0E7FF] p-4">
                                <div className="flex items-start gap-3">
                                  <div className="w-10 h-10 rounded-full bg-[#6366F1]/10 flex items-center justify-center flex-shrink-0">
                                    <Send className="w-5 h-5 text-[#6366F1]" />
                                  </div>
                                  <div>
                                    <h4 className="text-sm font-semibold text-[#4338CA]">Revision Submitted</h4>
                                    <p className="text-sm text-[#6366F1] mt-0.5">
                                      Your updated submission is being reviewed by the hiring manager.
                                    </p>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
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
