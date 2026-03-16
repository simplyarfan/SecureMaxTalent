"use client";

import { useState, useRef, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import { useUser } from "@/contexts/UserContext";
import {
  generateInitialAcknowledgementEmail,
  generateGeneralEmail,
} from "@/lib/email-templates";
import {
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  Calendar,
  FileText,
  MessageSquare,
  Video,
  Download,
  ExternalLink,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  User,
  ChevronRight,
  ChevronDown,
  Send,
  Pencil,
  Paperclip,
  Plus,
  Link2,
  X,
  Upload,
  Trash2,
  Loader2,
  RotateCcw,
  Reply,
  ArrowRight,
  CheckCircle,
  UserPlus,
} from "lucide-react";
import { clsx } from "clsx";
import { DocumentViewer } from "@/components/DocumentViewer";
import { CachedAttachmentViewer } from "@/components/CachedAttachmentViewer";

// Extracted modal components
import AIMatchReportModal from "./AIMatchReportModal";
import EditCandidateModal from "./EditCandidateModal";
import RejectConfirmationModal from "./RejectConfirmationModal";
import SendEmailModal from "./SendEmailModal";
import ScheduleInterviewModal from "./ScheduleInterviewModal";
import RescheduleInterviewModal from "./RescheduleInterviewModal";
import AttachmentUploadModal from "./AttachmentUploadModal";

// Shared types and helpers
import type {
  ApplicationData,
  ApplicationAttachment,
  Candidate,
  CommunicationItem,
  Interview,
} from "./types";
import {
  PIPELINE_STAGES,
  getStageIndex,
  formatDate,
  formatFullDate,
  formatFullDateTime,
  calculateDuration,
  getMatchColor,
  getAttachmentUrl,
  getResumeDownloadUrl,
} from "./types";

// Skeleton Components
function SkeletonHeader() {
  return (
    <div className="bg-white border-b">
      <div className="max-w-[1400px] mx-auto px-6 py-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="h-4 w-4 bg-gray-200 rounded animate-pulse" />
          <div className="h-4 w-32 bg-gray-200 rounded animate-pulse" />
        </div>
        <div className="flex items-start gap-4">
          <div className="h-16 w-16 rounded-full bg-gray-200 animate-pulse" />
          <div className="flex-1">
            <div className="h-7 w-48 bg-gray-200 rounded animate-pulse mb-2" />
            <div className="h-5 w-72 bg-gray-200 rounded animate-pulse mb-3" />
            <div className="flex gap-4">
              <div className="h-4 w-32 bg-gray-200 rounded animate-pulse" />
              <div className="h-4 w-28 bg-gray-200 rounded animate-pulse" />
              <div className="h-4 w-36 bg-gray-200 rounded animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SkeletonTabs() {
  return (
    <div className="bg-white border-b">
      <div className="max-w-[1400px] mx-auto px-6">
        <div className="flex gap-6 py-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-5 w-24 bg-gray-200 rounded animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  );
}

function SkeletonContent() {
  return (
    <div className="flex gap-6">
      <div className="flex-1 space-y-6">
        <div className="bg-white rounded-lg border p-6">
          <div className="h-6 w-32 bg-gray-200 rounded animate-pulse mb-4" />
          <div className="h-20 w-full bg-gray-200 rounded animate-pulse mb-4" />
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-4 w-full bg-gray-200 rounded animate-pulse" />
            ))}
          </div>
        </div>
        <div className="bg-white rounded-lg border p-6">
          <div className="h-6 w-24 bg-gray-200 rounded animate-pulse mb-4" />
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="border-l-2 border-gray-200 pl-4">
                <div className="h-5 w-48 bg-gray-200 rounded animate-pulse mb-2" />
                <div className="h-4 w-32 bg-gray-200 rounded animate-pulse mb-2" />
                <div className="h-4 w-64 bg-gray-200 rounded animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="w-[340px] space-y-4">
        <div className="bg-white rounded-lg border p-4">
          <div className="h-5 w-32 bg-gray-200 rounded animate-pulse mb-3" />
          <div className="h-4 w-full bg-gray-200 rounded animate-pulse mb-2" />
          <div className="h-4 w-3/4 bg-gray-200 rounded animate-pulse" />
        </div>
        <div className="bg-white rounded-lg border p-4">
          <div className="h-5 w-28 bg-gray-200 rounded animate-pulse mb-3" />
          <div className="h-8 w-full bg-gray-200 rounded animate-pulse" />
        </div>
      </div>
    </div>
  );
}

export default function ApplicantDetailClient() {
  const params = useParams();
  const router = useRouter();
  const { user } = useUser();
  const jobId = params.id as string;
  const candidateId = params.candidateId as string;

  // Prevent hydration mismatch: SWR persistent cache has data on client but not server
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => { setHasMounted(true); }, []);

  const [activeTab, setActiveTab] = useState<"overview" | "communication" | "interviews" | "activity" | "notes">("overview");
  const [showMicrosoftWarning, setShowMicrosoftWarning] = useState(false);
  const [activeProfileTab, setActiveProfileTab] = useState<"profile" | "attachments" | "coverLetter">("profile");
  const [showAIMatchReport, setShowAIMatchReport] = useState(false);
  const [isMatchExpanded, setIsMatchExpanded] = useState(true);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [showMoveConfirmation, setShowMoveConfirmation] = useState(false);
  const [showEditCandidateModal, setShowEditCandidateModal] = useState(false);
  const [newNoteContent, setNewNoteContent] = useState("");
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [isLinkedAppsExpanded, setIsLinkedAppsExpanded] = useState(true);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showAttachmentUploadModal, setShowAttachmentUploadModal] = useState(false);
  const [expandedAttachmentId, setExpandedAttachmentId] = useState<string | null>(null);
  const [isSendingRejectionEmail, setIsSendingRejectionEmail] = useState(false);
  const [showRejectionEmailConfirm, setShowRejectionEmailConfirm] = useState(false);
  const [isRunningAIMatch, setIsRunningAIMatch] = useState(false);
  const [aiMatchError, setAiMatchError] = useState<string | null>(null);
  const [showSendEmailModal, setShowSendEmailModal] = useState(false);
  const [showScheduleInterviewModal, setShowScheduleInterviewModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [interviewToReschedule, setInterviewToReschedule] = useState<Interview | null>(null);
  const [showCancelInterviewModal, setShowCancelInterviewModal] = useState(false);
  const [interviewToCancel, setInterviewToCancel] = useState<Interview | null>(null);
  const [sendCancellationEmail, setSendCancellationEmail] = useState(false);
  const [isCancellingInterview, setIsCancellingInterview] = useState(false);
  const [pendingStageChange, setPendingStageChange] = useState<string | null>(null); // Track pending stage for email modal
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isSchedulingInterview, setIsSchedulingInterview] = useState(false);
  const [isRescheduling, setIsRescheduling] = useState(false);
  // Communication states
  const [communications, setCommunications] = useState<CommunicationItem[]>([]);
  const [isLoadingCommunications, setIsLoadingCommunications] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState<CommunicationItem | null>(null);
  const [replyContent, setReplyContent] = useState("");
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [microsoftConnected, setMicrosoftConnected] = useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const { data, error, isLoading, mutate } = useSWR<{
    success: boolean;
    data: ApplicationData;
  }>(`/api/jobs/${jobId}/applicants/${candidateId}`, {
    revalidateOnFocus: false,
    refreshInterval: 30000, // Refresh every 30 seconds
  });

  const application = data?.data;
  const emailLogs = application?.emailLogs || [];
  const interviews = application?.interviews || [];

  const handleStatusChange = async (newStatus: string, shouldSendEmail: boolean = true) => {
    if (!application || isUpdatingStatus) return;
    setIsUpdatingStatus(true);
    setShowMoveConfirmation(false);

    try {
      // For stage transitions that require email notification, send email FIRST
      // Only update status if email succeeds
      if (shouldSendEmail) {
        // Generate email content based on the new status
        // Handle both registered candidates and guest applicants
        const candidateName = application.candidate?.fullName || "Candidate";
        const candidateEmail = application.candidate?.email || "";
        const jobTitle = application.job?.title || "Position";

        let emailContent: string;
        let subject: string;
        let templateType: string;

        // Select appropriate email template based on status transition
        if (newStatus === "SCREENING") {
          // NEW → SCREENING: Send initial acknowledgement
          emailContent = generateInitialAcknowledgementEmail({
            candidateName,
            candidateEmail,
            jobTitle,
            companyName: "SecureMax",
            senderName: user?.fullName,
          });
          subject = `Application Received - ${jobTitle} Position`;
          templateType = "INITIAL_ACKNOWLEDGEMENT";
        } else {
          // For other stages, use general update email
          subject = `Application Update - ${jobTitle} Position`;
          emailContent = generateGeneralEmail({
            candidateName,
            candidateEmail,
            jobTitle,
            companyName: "SecureMax",
            senderName: user?.fullName,
            subject,
            messageBody: `Your application status has been updated.`,
          });
          templateType = "GENERAL";
        }

        // Send the email via communication endpoint
        const emailRes = await fetch(`/api/applications/${application.id}/communication`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject,
            content: emailContent,
            templateType,
          }),
        });

        if (!emailRes.ok) {
          const errorData = await emailRes.json().catch(() => ({}));
          const errorMessage = errorData.error || "Failed to send notification email";
          console.error("Failed to send stage change email:", errorMessage);
          alert(`Could not move to next stage: ${errorMessage}\n\nPlease ensure Microsoft account is connected.`);
          setIsUpdatingStatus(false);
          return; // Don't update status if email failed
        }

      }

      // Email sent successfully (or not required), now update the status
      const res = await fetch(`/api/applications/${application.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      if (res.ok) {
        mutate();
        // Refresh communications if email was sent during this status change
        if (shouldSendEmail) {
          fetchCommunications();
        }
      } else {
        console.error("Failed to update application status");
        alert("Failed to update application status. Please try again.");
      }
    } catch (err) {
      console.error("Failed to update status:", err);
      alert("An error occurred while updating the application status.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleAddNote = async () => {
    if (!application || !newNoteContent.trim() || isAddingNote) return;
    setIsAddingNote(true);

    try {
      const res = await fetch(`/api/applications/${application.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newNoteContent.trim() }),
      });

      if (res.ok) {
        setNewNoteContent("");
        mutate();
      }
    } catch (err) {
      console.error("Failed to add note:", err);
    } finally {
      setIsAddingNote(false);
    }
  };

  const handleConfirmReject = async (reason: string) => {
    if (!application || isUpdatingStatus) return;
    setIsUpdatingStatus(true);

    try {
      // Use the atomic rejection endpoint - sends email FIRST, then updates status
      const res = await fetch(`/api/applications/${application.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rejectedAtStage: application.status, // Track where in the pipeline rejection occurred
          rejectedReason: reason, // Reason for rejection
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setShowRejectModal(false);
        mutate();
        fetchCommunications(); // Refresh to show rejection email in communication history
      } else {
        // Show error - email couldn't be sent, status not changed
        console.error("Failed to reject application:", data.error);
        alert(data.error || "Failed to send rejection email. Please try again.");
      }
    } catch (err) {
      console.error("Failed to reject:", err);
      alert("Failed to reject application. Please try again.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSendRejectionEmail = async () => {
    if (!application || isSendingRejectionEmail) return;
    setIsSendingRejectionEmail(true);

    try {
      const res = await fetch(`/api/applications/${application.id}/rejection-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (res.ok) {
        await mutate(); // Wait for revalidation before re-enabling
        fetchCommunications();
        setShowRejectionEmailConfirm(false);
        // Don't reset isSendingRejectionEmail — mutate() sets rejectionEmailSentAt
        // which hides the button entirely, so no need to re-enable it
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || "Failed to send rejection email");
        setIsSendingRejectionEmail(false);
      }
    } catch (err) {
      console.error("Failed to send rejection email:", err);
      setIsSendingRejectionEmail(false);
    }
  };

  // Helper to check if candidate has sufficient profile data for AI match
  const hasSufficientProfileData = (c: Candidate) => {
    const hasSkills = c.skills && c.skills.length > 0;
    const hasExperience = c.experience && c.experience.length > 0;
    const hasEducation = c.education && c.education.length > 0;
    const hasSummary = c.summary && c.summary.trim().length > 0;
    const hasCurrentTitle = c.currentTitle && c.currentTitle.trim().length > 0;
    return hasSkills || hasExperience || hasEducation || (hasSummary && hasCurrentTitle);
  };

  const handleRunAIMatch = async () => {
    if (!application || isRunningAIMatch) return;
    setIsRunningAIMatch(true);
    setAiMatchError(null);

    try {
      const res = await fetch(`/api/applications/${application.id}/ai-match`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const data = await res.json();

      if (res.ok && data.success) {
        mutate(); // Refresh to show the new AI match score
      } else {
        setAiMatchError(data.error || "Failed to calculate AI match score");
      }
    } catch (err) {
      console.error("Failed to run AI match:", err);
      setAiMatchError("An error occurred. Please try again.");
    } finally {
      setIsRunningAIMatch(false);
    }
  };

  // Fetch communications when Communication tab is active
  const fetchCommunications = async () => {
    if (!application?.id) return;
    setIsLoadingCommunications(true);
    try {
      const res = await fetch(`/api/applications/${application.id}/communication`);
      const data = await res.json();
      if (data.success) {
        setCommunications(data.data.communications || []);
        setMicrosoftConnected(data.data.microsoftConnected || false);
      }
    } catch (err) {
      console.error("Failed to fetch communications:", err);
    } finally {
      setIsLoadingCommunications(false);
    }
  };

  // OPTIMIZATION: Pre-fetch communications when page loads (not just on tab click)
  // This ensures data is ready when user clicks Communication tab
  useEffect(() => {
    if (application?.id && communications.length === 0) {
      fetchCommunications();
    }
  }, [application?.id]);

  // Also refresh when tab changes to communication (for manual refresh)
  useEffect(() => {
    if (activeTab === "communication" && application?.id && communications.length === 0) {
      fetchCommunications();
    }
  }, [activeTab, application?.id]);

  // AUTO-TRIGGER AI Match Analysis when page loads if:
  // 1. We have an application with no AI match score
  // 2. We haven't already tried running it (to avoid infinite loops)
  // Note: For guest applicants, the backend uses parsedData from the careers app
  const hasAutoTriggeredAIMatch = useRef(false);
  useEffect(() => {
    if (
      application?.id &&
      !application?.aiMatchScore &&
      !isRunningAIMatch &&
      !hasAutoTriggeredAIMatch.current
    ) {
      hasAutoTriggeredAIMatch.current = true;
      handleRunAIMatch();
    }
  }, [application?.id, application?.aiMatchScore, isRunningAIMatch]);

  // Send reply to an email
  const handleSendReply = async (replyToMessageId: string) => {
    if (!application?.id || !replyContent.trim() || isSendingReply) return;
    setIsSendingReply(true);
    try {
      const res = await fetch(`/api/applications/${application.id}/communication`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: replyContent,
          replyToMessageId,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setReplyContent("");
        setSelectedEmail(null);
        fetchCommunications(); // Refresh communication tab
        mutate(); // Refresh activity tab
      } else {
        console.error("Failed to send reply:", data.error);
      }
    } catch (err) {
      console.error("Failed to send reply:", err);
    } finally {
      setIsSendingReply(false);
    }
  };

  // Delete an attachment (called after confirmation)
  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!application?.id || deletingAttachmentId) return;

    setConfirmDeleteId(null); // Close the confirmation popover
    setDeletingAttachmentId(attachmentId);
    setDeleteError(null);

    try {
      const res = await fetch(`/api/applications/${application.id}/attachments?attachmentId=${attachmentId}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (res.ok && data.success) {
        // Refresh the data and wait for it to complete
        await mutate();
      } else {
        setDeleteError(data.error || "Failed to delete attachment");
        console.error("Failed to delete attachment:", data.error);
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Network error - please try again";
      setDeleteError(errorMsg);
      console.error("Failed to delete attachment:", err);
    } finally {
      setDeletingAttachmentId(null);
    }
  };

  // Derived state for UI logic
  const isRejected = application?.status === "REJECTED";
  const isWithdrawn = application?.status === "WITHDRAWN";
  const isClosedStatus = isRejected || isWithdrawn; // Can't add notes, attachments, or schedule interviews
  const isHired = application?.status === "HIRED";
  const isInScreeningStage = application?.status === "SCREENING";
  const isInInterviewStage = application?.status === "INTERVIEW";
  const isInOfferedStage = application?.status === "OFFERED";
  const isAtOrPastInterview = application
    ? getStageIndex(application.status) >= getStageIndex("INTERVIEW") || isRejected
    : false;

  // Loading state with skeletons (also show on SSR to avoid hydration mismatch with SWR cache)
  if (!hasMounted || isLoading) {
    return (
      <div className="min-h-screen bg-[#F8F9FA]">
        <SkeletonHeader />
        <SkeletonTabs />
        <div className="max-w-[1400px] mx-auto px-6 py-6">
          <SkeletonContent />
        </div>
      </div>
    );
  }

  if (error || !application) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4 bg-[#F8F9FA]">
        <AlertCircle className="h-12 w-12 text-red-500" />
        <h2 className="text-xl font-semibold text-gray-900">Application Not Found</h2>
        <p className="text-gray-600">This application may have been removed or you don&apos;t have access.</p>
        <button
          onClick={() => router.back()}
          className="mt-4 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
        >
          Go Back
        </button>
      </div>
    );
  }

  const { candidate, job, aiMatchScore, notes, linkedApplications, activities } = application;
  const currentStageIndex = getStageIndex(application.status);

  return (
    <div className="min-h-screen bg-[#F8F9FA]">
      {/* Header */}
      <div className="bg-white border-b">
        <div className="max-w-[1400px] mx-auto px-6 py-5">
          {/* Back Link */}
          <button
            onClick={() => router.push(`/dashboard/jobs/${jobId}`)}
            className="flex items-center gap-2 text-gray-500 hover:text-gray-700 text-sm mb-4"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to {job.title}</span>
          </button>

          {/* Candidate Info */}
          <div className="flex items-start gap-4">
            <div className="h-16 w-16 rounded-full bg-green-600 flex items-center justify-center text-white text-xl font-semibold flex-shrink-0">
              {candidate.fullName.split(" ").map((n) => n[0]).join("").slice(0, 2)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-semibold text-gray-900">{candidate.fullName}</h1>
                {application.isGuest ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                    Unregistered
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-600 border border-emerald-100">
                    Registered
                  </span>
                )}
                <button
                  onClick={() => setShowEditCandidateModal(true)}
                  className="text-gray-400 hover:text-gray-600"
                  title="Edit candidate details"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </div>
              <p className="text-gray-600 mt-0.5">
                {candidate.currentTitle || "Candidate"}
                {candidate.currentCompany && ` at ${candidate.currentCompany}`}
              </p>
              <div className="flex items-center gap-4 mt-2 text-sm text-gray-500 flex-wrap">
                {candidate.location && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4" />
                    {candidate.location}
                  </span>
                )}
                {candidate.phone && (
                  <span className="flex items-center gap-1.5">
                    <Phone className="h-4 w-4" />
                    {candidate.phone}
                  </span>
                )}
                <a href={`mailto:${candidate.email}`} className="flex items-center gap-1.5 text-blue-600 hover:underline">
                  <Mail className="h-4 w-4" />
                  {candidate.email}
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border-b">
        <div className="max-w-[1400px] mx-auto px-6">
          <div className="flex gap-1">
            {[
              { key: "overview", label: "Overview" },
              { key: "communication", label: "Communication", count: emailLogs.length },
              { key: "interviews", label: "Interviews", count: interviews.length },
              { key: "activity", label: "Activity", count: activities.length },
              { key: "notes", label: "Notes", count: notes.length },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as typeof activeTab)}
                className={`px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
                  activeTab === tab.key
                    ? "border-gray-900 text-gray-900"
                    : "border-transparent text-gray-500 hover:text-gray-700"
                }`}
              >
                {tab.label}
                {tab.count !== undefined && tab.count > 0 && (
                  <span className="ml-1.5 text-gray-400">({tab.count})</span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1400px] mx-auto px-6 py-6">
        <div className="flex gap-6">
          {/* Left Column - Main Content */}
          <div className="flex-1 min-w-0 space-y-6">
            {/* Tab-specific content */}
            {activeTab === "overview" && (
              <div className="bg-white rounded-lg border">
                <button
                  onClick={() => setIsMatchExpanded(!isMatchExpanded)}
                  className="w-full px-6 py-4 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-green-600 font-medium">+</span>
                    <span className="font-medium text-gray-900">Match (AI)</span>
                  </div>
                  <ChevronDown className={`h-5 w-5 text-gray-400 transition-transform ${isMatchExpanded ? "" : "-rotate-90"}`} />
                </button>

                {isMatchExpanded && aiMatchScore && (
                  <div className="px-6 pb-6 border-t">
                    <div className="flex items-center justify-between pt-4 mb-4">
                      <h3 className="font-medium text-gray-900">Summary</h3>
                      <button
                        onClick={() => setShowAIMatchReport(true)}
                        className="text-sm text-gray-600 hover:text-gray-900 flex items-center gap-1"
                      >
                        Applicant Match report (AI) <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Score Summary */}
                    <div className="flex items-center gap-4 mb-4">
                      <span className={`px-2.5 py-1 rounded text-white text-sm font-semibold ${getMatchColor(aiMatchScore.overallLabel)}`}>
                        {aiMatchScore.overallScore}
                      </span>
                      <span className="font-medium text-gray-700">{aiMatchScore.overallLabel}</span>
                      <div className="flex items-center gap-4 text-sm">
                        <span className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${getMatchColor(aiMatchScore.skillsLabel)}`} />
                          Skills: {aiMatchScore.skillsLabel}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${getMatchColor(aiMatchScore.experienceLabel)}`} />
                          Work Experience: {aiMatchScore.experienceLabel}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${getMatchColor(aiMatchScore.educationLabel)}`} />
                          Education: {aiMatchScore.educationLabel}
                        </span>
                      </div>
                    </div>

                    {/* Narrative */}
                    <p className="text-gray-600 text-sm leading-relaxed">{aiMatchScore.narrative}</p>
                  </div>
                )}

                {isMatchExpanded && !aiMatchScore && (
                  <div className="px-6 pb-6 border-t">
                    <div className="text-center py-8">
                      <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                        <RotateCcw className="w-6 h-6 text-gray-400" />
                      </div>

                      {hasSufficientProfileData(candidate) ? (
                        <>
                          <p className="text-gray-600 text-sm mb-4 max-w-sm mx-auto">
                            AI match analysis is available based on the candidate&apos;s profile data.
                          </p>
                          {aiMatchError && (
                            <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm max-w-sm mx-auto">
                              {aiMatchError}
                            </div>
                          )}
                          <button
                            onClick={handleRunAIMatch}
                            disabled={isRunningAIMatch}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isRunningAIMatch ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Analyzing...
                              </>
                            ) : (
                              <>
                                <RotateCcw className="w-4 h-4" />
                                Run AI Match Analysis
                              </>
                            )}
                          </button>
                        </>
                      ) : (
                        <>
                          <p className="text-gray-500 text-sm max-w-sm mx-auto">
                            AI match analysis requires profile data. Please add skills, experience, or education to the candidate&apos;s profile to enable this feature.
                          </p>
                          <button
                            onClick={() => setShowEditCandidateModal(true)}
                            className="mt-3 text-sm text-blue-600 hover:text-blue-700"
                          >
                            Edit candidate profile
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "communication" && (
              <div className="bg-white rounded-lg border p-6">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <h3 className="font-medium text-gray-900">Communication History</h3>
                    {microsoftConnected && (
                      <span className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-700">
                        Microsoft Connected
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      if (!user?.microsoftConnected) {
                        setShowMicrosoftWarning(true);
                      } else {
                        setShowSendEmailModal(true);
                      }
                    }}
                    className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
                  >
                    <Plus className="h-4 w-4" />
                    Send Email
                  </button>
                </div>

                {isLoadingCommunications ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
                  </div>
                ) : communications.length > 0 ? (
                  <div className="space-y-4">
                    {communications.map((comm) => (
                      <div
                        key={comm.id}
                        className={`border rounded-lg p-4 hover:bg-gray-50 cursor-pointer transition-colors ${
                          selectedEmail?.id === comm.id ? "ring-2 ring-green-500" : ""
                        } ${
                          comm.isFromCandidate && !comm.hasReply ? "border-red-400 border-2 bg-red-50/30" : ""
                        }`}
                        onClick={() => setSelectedEmail(selectedEmail?.id === comm.id ? null : comm)}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex items-start gap-3">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
                              comm.isFromCandidate
                                ? "bg-blue-100"
                                : "bg-green-100"
                            }`}>
                              <Mail className={`h-5 w-5 ${
                                comm.isFromCandidate
                                  ? "text-blue-600"
                                  : "text-green-600"
                              }`} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="font-medium text-gray-900 truncate">{comm.subject}</p>
                                {comm.isFromCandidate && !comm.isRead && (
                                  <span className="text-xs px-2 py-0.5 rounded bg-blue-500 text-white">New</span>
                                )}
                                {comm.isFromCandidate && !comm.hasReply && (
                                  <span className="text-xs px-2 py-0.5 rounded bg-red-500 text-white">Awaiting Reply</span>
                                )}
                              </div>
                              <p className="text-sm text-gray-500 mt-0.5">
                                {comm.isFromCandidate
                                  ? <>From: <span className="font-semibold text-gray-700">{comm.fromName || comm.from}</span></>
                                  : <>Sent by: <span className="font-semibold text-gray-700">{comm.fromName || comm.from}</span></>
                                }
                              </p>
                              {comm.bodyPreview && (
                                <p className="text-sm text-gray-400 mt-1 truncate max-w-md">
                                  {comm.bodyPreview}
                                </p>
                              )}
                              <div className="flex items-center gap-2 mt-2">
                                <span className={`text-xs px-2 py-0.5 rounded ${
                                  comm.isFromCandidate
                                    ? "bg-blue-100 text-blue-700"
                                    : "bg-green-100 text-green-700"
                                }`}>
                                  {comm.isFromCandidate ? "Received" : "Sent"}
                                </span>
                                {comm.templateType && !comm.isFromCandidate && (
                                  <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-600">
                                    {comm.templateType.replace(/_/g, " ")}
                                  </span>
                                )}
                                {(comm.hasAttachment || comm.hasAttachments) && (
                                  <span className="text-xs text-gray-500 flex items-center gap-1">
                                    <Paperclip className="h-3 w-3" />
                                    {comm.attachmentName || "Attachment"}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0 ml-4">
                            <p className="text-xs text-gray-500">{formatFullDate(comm.sentAt)}</p>
                            {comm.sentBy && (
                              <p className="text-xs text-gray-400 mt-1">by {comm.sentBy.fullName}</p>
                            )}
                          </div>
                        </div>

                        {/* Expanded email view with reply */}
                        {selectedEmail?.id === comm.id && (
                          <div className="mt-4 pt-4 border-t" onClick={(e) => e.stopPropagation()}>
                            {comm.body ? (
                              <div
                                className="text-sm text-gray-700 mb-4 prose prose-sm max-w-none"
                                dangerouslySetInnerHTML={{ __html: comm.body }}
                              />
                            ) : comm.bodyPreview ? (
                              <div className="text-sm text-gray-700 mb-4">
                                <p className="whitespace-pre-wrap">{comm.bodyPreview}</p>
                              </div>
                            ) : (
                              <div className="text-sm text-gray-500 mb-4 italic">
                                Email content not available. This email may have been sent before content storage was enabled.
                              </div>
                            )}

                            {/* Reply section - only show for received emails when Microsoft is connected */}
                            {comm.isFromCandidate && microsoftConnected && (
                              <div className="mt-4">
                                <textarea
                                  value={replyContent}
                                  onChange={(e) => setReplyContent(e.target.value)}
                                  placeholder="Type your reply..."
                                  className="w-full p-3 border rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                                  rows={4}
                                />
                                <div className="flex justify-end gap-2 mt-2">
                                  <button
                                    onClick={() => {
                                      setReplyContent("");
                                      setSelectedEmail(null);
                                    }}
                                    className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    onClick={() => handleSendReply(comm.id)}
                                    disabled={!replyContent.trim() || isSendingReply}
                                    className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                                  >
                                    {isSendingReply ? (
                                      <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Sending...
                                      </>
                                    ) : (
                                      <>
                                        <Send className="h-4 w-4" />
                                        Send Reply
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <Mail className="h-12 w-12 mx-auto text-gray-300 mb-4" />
                    <h4 className="font-medium text-gray-900 mb-1">No communication yet</h4>
                    <p className="text-gray-500 text-sm mb-4">Start a conversation with this candidate</p>
                    <button
                      onClick={() => {
                        if (!user?.microsoftConnected) {
                          setShowMicrosoftWarning(true);
                        } else {
                          setShowSendEmailModal(true);
                        }
                      }}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700"
                    >
                      Send Email
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === "interviews" && (
              <div className="bg-white rounded-lg border p-6">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="font-medium text-gray-900">Scheduled Interviews</h3>
                  {!isClosedStatus && (
                    <button
                      onClick={() => {
                        if (!user?.microsoftConnected) {
                          setShowMicrosoftWarning(true);
                          return;
                        }
                        setShowScheduleInterviewModal(true);
                      }}
                      className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
                    >
                      <Plus className="h-4 w-4" />
                      Schedule Interview
                    </button>
                  )}
                </div>
                {interviews.length > 0 ? (
                  <div className="space-y-4">
                    {interviews.map((interview) => (
                      <div key={interview.id} className="border rounded-lg p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="font-medium text-gray-900">
                              {interview.type.replace(/_/g, " ")}
                            </span>
                            <span className={`ml-2 text-xs px-2 py-0.5 rounded ${
                              interview.status === "SCHEDULED"
                                ? "bg-blue-100 text-blue-700"
                                : interview.status === "COMPLETED"
                                ? "bg-green-100 text-green-700"
                                : interview.status === "CANCELLED"
                                ? "bg-red-100 text-red-700"
                                : "bg-gray-100 text-gray-600"
                            }`}>
                              {interview.status}
                            </span>
                          </div>
                          {!isClosedStatus && (
                            <div className="flex items-center gap-2 flex-wrap">
                              {interview.status === "SCHEDULED" && (
                                <>
                                  <button
                                    onClick={async () => {
                                      // Optimistic update - instantly update UI
                                      mutate(
                                        (current) => {
                                          if (!current?.data) return current;
                                          return {
                                            ...current,
                                            data: {
                                              ...current.data,
                                              interviews: current.data.interviews.map((i: Interview) =>
                                                i.id === interview.id ? { ...i, status: "COMPLETED" } : i
                                              ),
                                            },
                                          };
                                        },
                                        false // Don't revalidate yet
                                      );
                                      try {
                                        const res = await fetch(
                                          `/api/interviews/${interview.id}`,
                                          {
                                            method: "PATCH",
                                            headers: { "Content-Type": "application/json" },
                                            body: JSON.stringify({ status: "COMPLETED" })
                                          }
                                        );
                                        if (!res.ok) {
                                          // Revert on error
                                          mutate();
                                          const errData = await res.json();
                                          console.error("Failed to complete interview:", errData.error);
                                        }
                                      } catch (error) {
                                        // Revert on error
                                        mutate();
                                        console.error("Error completing interview:", error);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-green-700 bg-green-50 hover:bg-green-100 rounded-lg border border-green-200 transition-colors"
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                    Complete
                                  </button>
                                  <button
                                    onClick={() => {
                                      setInterviewToReschedule(interview);
                                      setShowRescheduleModal(true);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200 transition-colors"
                                  >
                                    <RotateCcw className="h-4 w-4" />
                                    Reschedule
                                  </button>
                                  <button
                                    onClick={() => {
                                      setInterviewToCancel(interview);
                                      setSendCancellationEmail(false);
                                      setShowCancelInterviewModal(true);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg border border-red-200 transition-colors"
                                  >
                                    <X className="h-4 w-4" />
                                    Cancel
                                  </button>
                                </>
                              )}
                              {interview.meetingUrl && interview.status === "SCHEDULED" && (
                                <a
                                  href={interview.meetingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-lg border border-purple-200 transition-colors"
                                >
                                  <ExternalLink className="h-4 w-4" />
                                  Join Meeting
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                        <p className="text-sm text-gray-500 mt-1">
                          {formatFullDateTime(interview.scheduledAt)} • {interview.durationMinutes} min
                        </p>
                        {interview.interviewer && (
                          <p className="text-sm text-gray-500">Scheduled By: {interview.interviewer.fullName}</p>
                        )}
                        {interview.location && (
                          <p className="text-sm text-gray-500">
                            <MapPin className="inline h-3 w-3 mr-1" />
                            {interview.location}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <Video className="h-12 w-12 mx-auto text-gray-300 mb-4" />
                    <p className="text-gray-500">No interviews scheduled</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === "notes" && (
              <div className="bg-white rounded-lg border p-6">
                <h3 className="font-medium text-gray-900 mb-4">Notes</h3>

                {/* Add Note Form - Hidden for rejected applicants */}
                {!isClosedStatus && (
                  <div className="mb-6">
                    <textarea
                      value={newNoteContent}
                      onChange={(e) => setNewNoteContent(e.target.value)}
                      placeholder="Add a note about this candidate..."
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 resize-none"
                      rows={3}
                    />
                    <div className="flex justify-end mt-2">
                      <button
                        onClick={handleAddNote}
                        disabled={!newNoteContent.trim() || isAddingNote}
                        className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                      >
                        {isAddingNote ? (
                          <>
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            Adding...
                          </>
                        ) : (
                          <>
                            <Plus className="h-4 w-4" />
                            Add Note
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Notes List */}
                <div className="space-y-4">
                  {notes.map((note) => (
                    <div key={note.id} className="border-b pb-4 last:border-0">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="font-medium text-gray-900">{note.user.fullName}</span>
                        <span className="text-sm text-gray-400">{formatFullDate(note.createdAt)}</span>
                      </div>
                      <p className="text-gray-600">{note.content}</p>
                    </div>
                  ))}
                  {notes.length === 0 && (
                    <div className="text-center py-8">
                      <MessageSquare className="h-10 w-10 mx-auto text-gray-300 mb-3" />
                      <p className="text-gray-500 text-sm">
                        {isRejected
                          ? "No notes were added for this candidate."
                          : "No notes yet. Add your first note above."}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === "activity" && (
              <div className="bg-white rounded-lg border p-6">
                <h3 className="font-medium text-gray-900 mb-6">Activity Timeline</h3>

                {activities.length > 0 ? (
                  <div className="flow-root">
                    <ul className="-mb-8">
                      {activities.map((activity, index) => {
                        // Determine icon and color based on activity type
                        const getActivityIcon = (type: string) => {
                          // Handle status change variations like STATUS_CHANGED_TO_SCREENING
                          if (type.startsWith("STATUS_CHANGED")) {
                            return { icon: ArrowRight, color: "bg-purple-100 text-purple-600" };
                          }
                          switch (type) {
                            case "APPLICATION_SUBMITTED":
                              return { icon: FileText, color: "bg-blue-100 text-blue-600" };
                            case "INTERVIEW_SCHEDULED":
                            case "interview_scheduled":
                              return { icon: Calendar, color: "bg-green-100 text-green-600" };
                            case "INTERVIEW_CANCELLED":
                            case "interview_cancelled":
                              return { icon: Clock, color: "bg-red-100 text-red-600" };
                            case "INTERVIEW_RESCHEDULED":
                              return { icon: Clock, color: "bg-yellow-100 text-yellow-600" };
                            case "INTERVIEW_COMPLETED":
                            case "interview_completed":
                              return { icon: CheckCircle, color: "bg-green-100 text-green-600" };
                            case "EMAIL_SENT":
                              return { icon: Mail, color: "bg-blue-100 text-blue-600" };
                            case "REJECTION_EMAIL_SENT":
                              return { icon: Mail, color: "bg-red-100 text-red-600" };
                            case "EMAIL_REPLIED":
                              return { icon: Reply, color: "bg-blue-100 text-blue-600" };
                            case "NOTE_ADDED":
                              return { icon: MessageSquare, color: "bg-yellow-100 text-yellow-600" };
                            case "DOCUMENT_UPLOADED":
                            case "ATTACHMENT_ADDED":
                            case "ATTACHMENT_REMOVED":
                              return { icon: Paperclip, color: "bg-gray-100 text-gray-600" };
                            case "AI_ANALYSIS_RUN":
                            case "AI_MATCH_COMPLETED":
                              return { icon: RotateCcw, color: "bg-indigo-100 text-indigo-600" };
                            case "CANDIDATE_ADDED":
                              return { icon: UserPlus, color: "bg-green-100 text-green-600" };
                            default:
                              return { icon: Clock, color: "bg-gray-100 text-gray-600" };
                          }
                        };

                        const { icon: Icon, color } = getActivityIcon(activity.type);

                        // Format description based on activity type
                        const getActivityDescription = (activity: { type: string; description: string; user?: string }) => {
                          const type = activity.type.replace(/_/g, " ").toLowerCase();
                          const capitalizedType = type.charAt(0).toUpperCase() + type.slice(1);
                          if (activity.user) {
                            return `${capitalizedType} by ${activity.user}`;
                          }
                          return capitalizedType;
                        };

                        const isLast = index === activities.length - 1;

                        return (
                          <li key={activity.id}>
                            <div className="relative pb-8">
                              {/* Connecting line - only show if not last item */}
                              {!isLast && (
                                <span
                                  className="absolute left-4 top-4 -ml-px h-full w-0.5 bg-gray-200"
                                  aria-hidden="true"
                                />
                              )}
                              <div className="relative flex space-x-3">
                                {/* Icon circle */}
                                <div>
                                  <span className={`h-8 w-8 rounded-full ${color} flex items-center justify-center ring-4 ring-white`}>
                                    <Icon className="h-4 w-4" aria-hidden="true" />
                                  </span>
                                </div>
                                {/* Content */}
                                <div className="flex min-w-0 flex-1 justify-between space-x-4 pt-1.5">
                                  <div>
                                    <p className="text-sm text-gray-900">
                                      {getActivityDescription(activity)}
                                    </p>
                                  </div>
                                  <div className="whitespace-nowrap text-right text-xs text-gray-500">
                                    {formatFullDateTime(activity.timestamp)}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <Clock className="h-12 w-12 mx-auto text-gray-300 mb-4" />
                    <p className="text-gray-500">No activity recorded yet</p>
                    <p className="text-sm text-gray-400 mt-1">
                      Activity will appear here as you interact with this application
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Profile/Resume Card - Shows in ALL tabs */}
            <div className="bg-white rounded-lg border">
              <div className="px-6 py-4 flex items-center justify-between border-b">
                <div className="flex gap-2">
                  <button
                    onClick={() => setActiveProfileTab("profile")}
                    className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 ${
                      activeProfileTab === "profile"
                        ? "bg-green-600 text-white"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    <User className="h-4 w-4" />
                    Profile
                  </button>
                  <button
                    onClick={() => setActiveProfileTab("attachments")}
                    className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 ${
                      activeProfileTab === "attachments"
                        ? "bg-green-600 text-white"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    <Paperclip className="h-4 w-4" />
                    View Attachments
                    <span className={`text-xs px-1.5 py-0.5 rounded ${
                      activeProfileTab === "attachments"
                        ? "bg-green-500 text-white"
                        : "bg-gray-200 text-gray-600"
                    }`}>
                      {(candidate.resumeUrl ? 1 : 0) + (application.attachments?.length || 0)}/5
                    </span>
                  </button>
                  {application.coverLetter && (
                    <button
                      onClick={() => setActiveProfileTab("coverLetter")}
                      className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 ${
                        activeProfileTab === "coverLetter"
                          ? "bg-green-600 text-white"
                          : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}
                    >
                      <FileText className="h-4 w-4" />
                      Cover Letter
                    </button>
                  )}
                </div>
                {candidate.linkedinUrl && (
                  <a
                    href={candidate.linkedinUrl.startsWith("http") ? candidate.linkedinUrl : `https://${candidate.linkedinUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-gray-600 hover:text-gray-900 flex items-center gap-1.5"
                  >
                    <span className="w-5 h-5 bg-[#0A66C2] rounded flex items-center justify-center">
                      <span className="text-white text-xs font-bold">in</span>
                    </span>
                    View Profile
                  </a>
                )}
              </div>

              <div className="p-6">
                {activeProfileTab === "profile" && (
                  <div className="space-y-8">
                    {/* Experience */}
                    <div>
                      <h3 className="font-medium text-gray-900 mb-4">Experience</h3>
                      <div className="space-y-6">
                        {candidate.experience && candidate.experience.length > 0 ? (
                          candidate.experience.map((exp, index) => (
                            <div key={exp.id || `exp-${index}`} className="flex gap-6">
                              <div className="w-40 flex-shrink-0">
                                <div className="text-sm font-medium text-gray-900">
                                  {formatDate(exp.startDate)} - {exp.isCurrent ? "Current" : formatDate(exp.endDate)}
                                </div>
                                <div className="text-xs text-gray-500">
                                  {calculateDuration(exp.startDate, exp.endDate, exp.isCurrent)}
                                </div>
                              </div>
                              <div className="flex-1">
                                <div>
                                  <h4 className="font-medium text-gray-900">{exp.title}</h4>
                                  <p className="text-gray-600">{exp.company}</p>
                                </div>
                                {exp.description && (
                                  <p className="text-sm text-gray-600 mt-2">{exp.description}</p>
                                )}
                                {exp.achievements && exp.achievements.length > 0 && (
                                  <ul className="mt-2 text-sm text-gray-600 space-y-1">
                                    {exp.achievements.slice(0, 3).map((ach, i) => (
                                      <li key={i}>* {ach}</li>
                                    ))}
                                    {exp.achievements && exp.achievements.length > 3 && (
                                      <button className="text-blue-600 hover:underline text-xs font-medium">
                                        SHOW MORE
                                      </button>
                                    )}
                                  </ul>
                                )}
                              </div>
                            </div>
                          ))
                        ) : (
                          <p className="text-gray-500 text-sm">No experience listed</p>
                        )}
                      </div>
                    </div>

                    {/* Education */}
                    <div>
                      <h3 className="font-medium text-gray-900 mb-4">Education</h3>
                      <div className="space-y-4">
                        {candidate.education && candidate.education.length > 0 ? (
                          candidate.education.map((edu, index) => (
                            <div key={edu.id || `edu-${index}`} className="flex gap-6">
                              <div className="w-40 flex-shrink-0">
                                <div className="text-sm font-medium text-gray-900">
                                  {formatDate(edu.startDate)} - {formatDate(edu.endDate)}
                                </div>
                              </div>
                              <div className="flex-1">
                                <div>
                                  <h4 className="font-medium text-gray-900">{edu.institution}</h4>
                                  <p className="text-gray-600">
                                    {edu.degree}{edu.field && ` in ${edu.field}`}
                                  </p>
                                </div>
                              </div>
                            </div>
                          ))
                        ) : (
                          <p className="text-gray-500 text-sm">No education details for this candidate yet.</p>
                        )}
                      </div>
                    </div>

                    {/* Certifications */}
                    {candidate.certifications && candidate.certifications.length > 0 && (
                      <div>
                        <h3 className="font-medium text-gray-900 mb-4">Certifications</h3>
                        <div className="space-y-4">
                          {candidate.certifications.map((cert, index) => (
                            <div key={cert.id || `cert-${index}`} className="flex gap-6">
                              <div className="w-40 flex-shrink-0">
                                {cert.issueDate && (
                                  <div className="text-sm font-medium text-gray-900">
                                    {formatDate(cert.issueDate)}
                                    {cert.expiryDate && ` - ${formatDate(cert.expiryDate)}`}
                                  </div>
                                )}
                              </div>
                              <div className="flex-1">
                                <div>
                                  <h4 className="font-medium text-gray-900">{cert.name}</h4>
                                  {cert.issuer && (
                                    <p className="text-gray-600">{cert.issuer}</p>
                                  )}
                                  {cert.credentialId && (
                                    <p className="text-xs text-gray-500 mt-1">
                                      Credential ID: {cert.credentialId}
                                    </p>
                                  )}
                                  {cert.credentialUrl && (
                                    <a
                                      href={cert.credentialUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-xs text-blue-600 hover:underline flex items-center gap-1 mt-1"
                                    >
                                      Verify Credential <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeProfileTab === "attachments" && (
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <p className="text-sm text-gray-500">
                        {(candidate.resumeUrl ? 1 : 0) + (application.attachments?.length || 0)}/5 attachments used
                      </p>
                      {!isClosedStatus && ((candidate.resumeUrl ? 1 : 0) + (application.attachments?.length || 0)) < 5 && (
                        <button
                          onClick={() => setShowAttachmentUploadModal(true)}
                          className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
                        >
                          <Plus className="h-4 w-4" />
                          Add Attachment
                        </button>
                      )}
                    </div>

                    {/* Collapsible attachment bars */}
                    {(candidate.resumeUrl || (application.attachments && application.attachments.length > 0)) ? (
                      <div className="space-y-2">
                        {/* Candidate's original resume - collapsible */}
                        {candidate.resumeUrl && (
                          <div className="border rounded-lg overflow-hidden">
                            <button
                              onClick={() => setExpandedAttachmentId(expandedAttachmentId === "resume" ? null : "resume")}
                              className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                            >
                              <div className="flex items-center gap-3">
                                <FileText className="h-5 w-5 text-blue-600" />
                                <div className="text-left">
                                  <span className="text-sm font-medium text-gray-900 block">
                                    {candidate.resumeFileName || "Resume"}
                                  </span>
                                  <span className="text-xs text-gray-500">Original resume from application</span>
                                </div>
                              </div>
                              <ChevronDown className={`h-5 w-5 text-gray-400 transition-transform ${expandedAttachmentId === "resume" ? "" : "-rotate-90"}`} />
                            </button>
                            {/* Render but hide when collapsed - allows prefetching */}
                            <div className={`p-4 border-t bg-white ${expandedAttachmentId === "resume" ? "" : "hidden"}`}>
                              <DocumentViewer
                                url={candidate.resumeUrl}
                                fileName={candidate.resumeFileName || undefined}
                                documentId={candidate.resumeDocumentId || undefined}
                                className="rounded-lg border"
                              />
                            </div>
                          </div>
                        )}

                        {/* Application-specific attachments uploaded by recruiters - collapsible */}
                        {application.attachments?.map((attachment) => (
                          <div key={attachment.id} className="border rounded-lg overflow-hidden">
                            <button
                              onClick={() => setExpandedAttachmentId(expandedAttachmentId === attachment.id ? null : attachment.id)}
                              className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                            >
                              <div className="flex items-center gap-3">
                                <Paperclip className="h-5 w-5 text-green-600" />
                                <div className="text-left">
                                  <span className="text-sm font-medium text-gray-900 block">
                                    {attachment.displayName}
                                  </span>
                                  <span className="text-xs text-gray-500">
                                    {attachment.fileName} • Added by recruiter
                                  </span>
                                </div>
                              </div>
                              <ChevronDown className={`h-5 w-5 text-gray-400 transition-transform ${expandedAttachmentId === attachment.id ? "" : "-rotate-90"}`} />
                            </button>
                            {/* Render but hide when collapsed - allows prefetching */}
                            <div className={`p-4 border-t bg-white ${expandedAttachmentId === attachment.id ? "" : "hidden"}`}>
                              <CachedAttachmentViewer
                                attachmentId={attachment.id}
                                storagePath={attachment.storagePath}
                                fileName={attachment.fileName || "document"}
                                fileType={attachment.fileType}
                                fileUrl={attachment.fileUrl || ""}
                                displayName={attachment.displayName || attachment.fileName || "Attachment"}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12 border rounded-lg bg-gray-50">
                        <Paperclip className="h-12 w-12 mx-auto text-gray-300 mb-4" />
                        <p className="text-gray-500 mb-2">No attachments yet</p>
                        <p className="text-sm text-gray-400 mb-4">
                          Add supporting documents like offer letters, assessments, or reference checks
                        </p>
                        {!isClosedStatus && (
                          <button
                            onClick={() => setShowAttachmentUploadModal(true)}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700"
                          >
                            <Plus className="h-4 w-4" />
                            Add First Attachment
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {activeProfileTab === "coverLetter" && application.coverLetter && (
                  <div>
                    <div className="prose prose-sm max-w-none">
                      <h3 className="font-medium text-gray-900 mb-4">Cover Letter</h3>
                      <div className="bg-gray-50 rounded-lg p-4 border">
                        <p className="whitespace-pre-wrap text-gray-700 leading-relaxed">
                          {application.coverLetter}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column - Sidebar */}
          <div className="w-[340px] flex-shrink-0 space-y-4">
            {/* Applicant Profile Card */}
            <div className="bg-white rounded-lg border p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="px-2 py-1 bg-green-600 text-white text-xs font-medium rounded">
                  Applicant profile
                </span>
                <User className="h-5 w-5 text-gray-400" />
              </div>

              <h3 className="font-semibold text-gray-900 text-lg">{job.title}</h3>
              <div className="text-sm text-gray-500 space-y-1 mt-1">
                <p>{job.location}</p>
                <p>
                  <a
                    href={`${process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3000"}/jobs/${jobId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:underline"
                  >
                    View job posting
                  </a>
                  {" "}<ExternalLink className="h-3 w-3 inline" />
                </p>
                <p>
                  <span className="text-blue-600">
                    {candidate.addedBy
                      ? `Added by ${candidate.addedBy.fullName}`
                      : application.source || "Direct Application"}
                  </span>
                  {" "}• {formatFullDate(application.appliedAt)}
                </p>
              </div>

              {/* Pipeline Stages */}
              <div className="mt-4">
                <div className="flex gap-0.5 mb-1">
                  {PIPELINE_STAGES.map((stage, idx) => {
                    // Get the stage at which rejection/withdrawal happened (default to NEW if not set)
                    const rejectedAtStageIdx = isRejected
                      ? (application.rejectedAtStage
                          ? getStageIndex(application.rejectedAtStage)
                          : 0) // Default to NEW (0) if rejectedAtStage is not set
                      : -1;
                    const withdrawnAtStageIdx = isWithdrawn
                      ? (application.withdrawnAtStage
                          ? getStageIndex(application.withdrawnAtStage)
                          : 0) // Default to NEW (0) if withdrawnAtStage is not set
                      : -1;

                    const isBeforeRejection = isRejected && idx < rejectedAtStageIdx;
                    const isRejectionStage = isRejected && idx === rejectedAtStageIdx;
                    const isBeforeWithdrawal = isWithdrawn && idx < withdrawnAtStageIdx;
                    const isWithdrawalStage = isWithdrawn && idx === withdrawnAtStageIdx;
                    const isActive = !isClosedStatus && idx <= currentStageIndex;

                    return (
                      <div
                        key={stage.key}
                        className={`h-1.5 flex-1 rounded-full ${
                          isRejectionStage ? "bg-red-500" :
                          isBeforeRejection ? "bg-green-500" :
                          isWithdrawalStage ? "bg-amber-500" :
                          isBeforeWithdrawal ? "bg-green-500" :
                          isActive ? "bg-green-500" : "bg-gray-200"
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="flex justify-between text-[10px]">
                  {PIPELINE_STAGES.map((stage, idx) => {
                    // Get the stage at which rejection happened (default to NEW if not set)
                    const rejectedAtStageIdx = isRejected
                      ? (application.rejectedAtStage
                          ? getStageIndex(application.rejectedAtStage)
                          : 0) // Default to NEW (0) if rejectedAtStage is not set
                      : -1;
                    const isRejectionStage = isRejected && idx === rejectedAtStageIdx;

                    // Get the stage at which withdrawal happened
                    const withdrawnAtStageIdx = isWithdrawn
                      ? (application.withdrawnAtStage
                          ? getStageIndex(application.withdrawnAtStage)
                          : 0)
                      : -1;
                    const isWithdrawalStage = isWithdrawn && idx === withdrawnAtStageIdx;

                    return (
                      <span
                        key={stage.key}
                        className={
                          isRejectionStage ? "text-red-500 font-medium" :
                          isWithdrawalStage ? "text-amber-600 font-medium" :
                          "text-gray-400"
                        }
                      >
                        {isRejectionStage ? "Rejected" : isWithdrawalStage ? "Withdrawn" : stage.label}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              {isRejected ? (
                <div className="mt-4">
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-3">
                    <div className="flex items-center gap-2 text-red-700 mb-1">
                      <XCircle className="w-4 h-4" />
                      <span className="font-medium text-sm">Candidate Rejected</span>
                    </div>
                    {application.rejectedReason && (
                      <p className="text-sm text-red-700 mb-1">
                        <span className="font-medium">Reason:</span> {application.rejectedReason}
                      </p>
                    )}
                    <p className="text-xs text-red-600">
                      No further actions can be taken.
                    </p>
                  </div>
                  {/* Send Rejection Email Button - only if not already sent */}
                  {!application.rejectionEmailSentAt ? (
                    <div className="relative">
                      {!showRejectionEmailConfirm ? (
                        <button
                          onClick={() => setShowRejectionEmailConfirm(true)}
                          disabled={isSendingRejectionEmail}
                          className="w-full px-4 py-2 bg-gray-700 text-white rounded-lg text-sm font-medium hover:bg-gray-800 flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <Mail className="w-4 h-4" />
                          Send Rejection Email
                        </button>
                      ) : (
                        <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                          <p className="text-sm text-gray-700 mb-3">
                            Send rejection email to <span className="font-medium">{candidate.fullName}</span>?
                          </p>
                          <div className="flex gap-2">
                            <button
                              onClick={() => setShowRejectionEmailConfirm(false)}
                              disabled={isSendingRejectionEmail}
                              className="flex-1 px-3 py-1.5 text-sm text-gray-600 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={handleSendRejectionEmail}
                              disabled={isSendingRejectionEmail}
                              className="flex-1 px-3 py-1.5 text-sm text-white bg-gray-700 rounded-md hover:bg-gray-800 flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {isSendingRejectionEmail ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  Sending...
                                </>
                              ) : (
                                <>
                                  <Mail className="w-3.5 h-3.5" />
                                  Confirm
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-green-600 text-sm">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Rejection email sent {formatFullDateTime(application.rejectionEmailSentAt)}</span>
                    </div>
                  )}
                </div>
              ) : isWithdrawn ? (
                <div className="mt-4">
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <div className="flex items-center gap-2 text-amber-700 mb-1">
                      <AlertCircle className="w-4 h-4" />
                      <span className="font-medium text-sm">Candidate Withdrawn</span>
                    </div>
                    <p className="text-xs text-amber-600">
                      This candidate withdrew their application{application.withdrawnAt ? ` on ${formatFullDateTime(application.withdrawnAt)}` : ""}.
                    </p>
                    {application.withdrawnReason && (
                      <div className="mt-2 pt-2 border-t border-amber-200">
                        <p className="text-xs text-amber-700">
                          <span className="font-medium">Reason:</span> {application.withdrawnReason}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              ) : isHired ? (
                // Show success message for HIRED candidates - no action buttons needed
                <div className="mt-4">
                  <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                    <div className="flex items-center gap-2 text-green-700 mb-1">
                      <CheckCircle2 className="w-4 h-4" />
                      <span className="font-medium text-sm">Candidate Hired</span>
                    </div>
                    <p className="text-xs text-green-600">
                      This candidate has been successfully hired for this position.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2 mt-4">
                  <div className="relative flex-1">
                    {/* Get the next stage */}
                    {(() => {
                      const nextStage = PIPELINE_STAGES[currentStageIndex + 1];
                      const currentStage = PIPELINE_STAGES[currentStageIndex];
                      return (
                        <>
                          <button
                            onClick={() => setShowMoveConfirmation(!showMoveConfirmation)}
                            disabled={isUpdatingStatus || !nextStage}
                            className="w-full px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isUpdatingStatus ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Moving...
                              </>
                            ) : (
                              `Move forward`
                            )}
                          </button>
                          {showMoveConfirmation && nextStage && (
                            <div className="absolute bottom-full left-0 right-0 mb-2 bg-white border rounded-lg shadow-lg z-10 p-3">
                              <div className="text-sm mb-3">
                                <p className="font-medium text-gray-900 mb-1">Move to {nextStage.label}?</p>
                                <p className="text-xs text-gray-500">
                                  {currentStage?.label} → {nextStage.label}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 text-amber-600 bg-amber-50 rounded px-2 py-1.5 mb-3">
                                <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                                <span className="text-xs">This action cannot be undone</span>
                              </div>
                              {/* Info about email notification - only shown for NEW → SCREENING transition */}
                              {nextStage.key === "SCREENING" && (
                                <div className="flex items-center gap-2 p-2 bg-blue-50 rounded-lg mb-3">
                                  <Mail className="h-4 w-4 text-blue-600 flex-shrink-0" />
                                  <p className="text-xs text-blue-700">
                                    An email notification will be sent to {candidate.fullName}
                                  </p>
                                </div>
                              )}
                              <div className="flex gap-2">
                                <button
                                  onClick={() => setShowMoveConfirmation(false)}
                                  className="flex-1 px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50"
                                >
                                  Cancel
                                </button>
                                <button
                                  onClick={() => handleStatusChange(nextStage.key, nextStage.key === "SCREENING")}
                                  disabled={isUpdatingStatus}
                                  className="flex-1 px-3 py-1.5 text-sm bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                                >
                                  Confirm
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                  {/* Show Reject button in SCREENING, INTERVIEW, and OFFERED stages */}
                  {(isInScreeningStage || isInInterviewStage || isInOfferedStage) && (
                    <button
                      onClick={() => setShowRejectModal(true)}
                      disabled={isUpdatingStatus}
                      className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50"
                    >
                      Reject
                    </button>
                  )}
                </div>
              )}

              {/* Linked Job Applications */}
              <div className="mt-4 pt-4 border-t">
                <button
                  onClick={() => setIsLinkedAppsExpanded(!isLinkedAppsExpanded)}
                  className="flex items-center justify-between w-full text-sm text-gray-600 hover:text-gray-900"
                >
                  <span className="flex items-center gap-2">
                    <Link2 className="h-4 w-4" />
                    Linked job applications
                    {linkedApplications && linkedApplications.length > 0 && (
                      <span className="bg-gray-100 text-gray-600 text-xs px-1.5 py-0.5 rounded">
                        {linkedApplications.length}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      isLinkedAppsExpanded ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {isLinkedAppsExpanded && (
                  <div className="mt-3 space-y-2">
                    {linkedApplications && linkedApplications.length > 0 ? (
                      linkedApplications.map((linkedApp) => (
                        <Link
                          key={linkedApp.id}
                          href={`/dashboard/jobs/${linkedApp.jobId}/applicants/${candidate.id}`}
                          className="block p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-900 truncate">
                                {linkedApp.jobTitle}
                              </p>
                              <p className="text-xs text-gray-500 mt-0.5">
                                {linkedApp.department && `${linkedApp.department} • `}
                                {linkedApp.location}
                              </p>
                            </div>
                            <span
                              className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
                                linkedApp.applicationStatus === "HIRED"
                                  ? "bg-green-100 text-green-700"
                                  : linkedApp.applicationStatus === "REJECTED"
                                  ? "bg-red-100 text-red-700"
                                  : linkedApp.applicationStatus === "WITHDRAWN"
                                  ? "bg-yellow-100 text-yellow-700"
                                  : linkedApp.applicationStatus === "INTERVIEW"
                                  ? "bg-blue-100 text-blue-700"
                                  : linkedApp.applicationStatus === "OFFER"
                                  ? "bg-purple-100 text-purple-700"
                                  : "bg-gray-100 text-gray-700"
                              }`}
                            >
                              {linkedApp.applicationStatus.replace(/_/g, " ")}
                            </span>
                          </div>
                          <p className="text-xs text-gray-400 mt-1">
                            Applied {formatFullDate(linkedApp.appliedAt)}
                          </p>
                        </Link>
                      ))
                    ) : (
                      <p className="text-sm text-gray-500 py-2">
                        No other job applications from this candidate
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Attachments - Simple list with download/delete buttons */}
            <div className="bg-white rounded-lg border p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <h4 className="font-medium text-gray-900">Attachments</h4>
                  <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                    {(candidate.resumeUrl ? 1 : 0) + (application.attachments?.length || 0)}/5
                  </span>
                </div>
                {!isClosedStatus && ((candidate.resumeUrl ? 1 : 0) + (application.attachments?.length || 0)) < 5 && (
                  <button
                    onClick={() => setShowAttachmentUploadModal(true)}
                    className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                )}
              </div>
              {(candidate.resumeUrl || (application.attachments && application.attachments.length > 0)) ? (
                <div className="space-y-2">
                  {/* Show resume if available */}
                  {candidate.resumeUrl && (
                    <div className="flex items-center justify-between p-2 bg-gray-50 rounded-lg">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <FileText className="h-4 w-4 text-blue-500 flex-shrink-0" />
                        <span className="text-sm text-gray-700 truncate">
                          {candidate.resumeFileName || "Resume"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <a
                          href={getResumeDownloadUrl(candidate)}
                          download={candidate.resumeFileName || "resume"}
                          className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          title="Download"
                        >
                          <Download className="h-4 w-4" />
                        </a>
                      </div>
                    </div>
                  )}
                  {/* Show delete error if any */}
                  {deleteError && (
                    <div className="p-2 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600 flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 flex-shrink-0" />
                      <span>{deleteError}</span>
                      <button
                        onClick={() => setDeleteError(null)}
                        className="ml-auto p-0.5 hover:bg-red-100 rounded"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                  {/* Show other attachments */}
                  {application.attachments?.map((attachment) => {
                    const isDeleting = deletingAttachmentId === attachment.id;
                    return (
                      <div
                        key={attachment.id}
                        className={`flex items-center justify-between p-2 bg-gray-50 rounded-lg ${isDeleting ? 'opacity-50' : ''}`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          {isDeleting ? (
                            <Loader2 className="h-4 w-4 text-gray-400 flex-shrink-0 animate-spin" />
                          ) : (
                            <FileText className="h-4 w-4 text-gray-400 flex-shrink-0" />
                          )}
                          <span className="text-sm text-gray-700 truncate">
                            {attachment.displayName}
                            {isDeleting && <span className="ml-2 text-gray-500 text-xs">Deleting...</span>}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <a
                            href={getAttachmentUrl(attachment, 'download')}
                            download={attachment.fileName}
                            className={`p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors ${isDeleting ? 'pointer-events-none' : ''}`}
                            title="Download"
                          >
                            <Download className="h-4 w-4" />
                          </a>
                          {!isClosedStatus && (
                            <div className="relative">
                              <button
                                onClick={() => setConfirmDeleteId(confirmDeleteId === attachment.id ? null : attachment.id)}
                                disabled={isDeleting || !!deletingAttachmentId}
                                className={`p-1.5 rounded transition-colors ${
                                  isDeleting || deletingAttachmentId
                                    ? 'text-gray-300 cursor-not-allowed'
                                    : 'text-gray-500 hover:text-red-600 hover:bg-red-50'
                                }`}
                                title={isDeleting ? 'Deleting...' : 'Delete'}
                              >
                                {isDeleting ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Trash2 className="h-4 w-4" />
                                )}
                              </button>
                              {/* Inline confirmation popover */}
                              {confirmDeleteId === attachment.id && (
                                <div className="absolute right-0 top-full mt-1 z-50 bg-white rounded-lg shadow-lg border p-3 min-w-[200px]">
                                  <p className="text-sm text-gray-700 mb-3">Delete this attachment?</p>
                                  <div className="flex gap-2 justify-end">
                                    <button
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded transition-colors"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      onClick={() => handleDeleteAttachment(attachment.id)}
                                      className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded transition-colors"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-3">
                  <Paperclip className="h-6 w-6 mx-auto text-gray-300 mb-1" />
                  <p className="text-sm text-gray-500">No attachments</p>
                </div>
              )}
            </div>

            {/* Skills */}
            <div className="bg-white rounded-lg border p-4">
              <h4 className="font-medium text-gray-900">Skills</h4>
              {candidate.skills && candidate.skills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {candidate.skills.map((skill, i) => (
                    <span key={i} className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded text-xs">
                      {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500 mt-2">No skills added yet</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* AI Match Report Modal */}
      {showAIMatchReport && aiMatchScore && (
        <AIMatchReportModal
          aiMatchScore={aiMatchScore}
          candidate={candidate}
          onClose={() => setShowAIMatchReport(false)}
          onRerun={handleRunAIMatch}
          isRerunning={isRunningAIMatch}
        />
      )}

      {/* Edit Candidate Modal */}
      {showEditCandidateModal && (
        <EditCandidateModal
          candidate={candidate}
          candidateId={candidateId}
          onClose={() => setShowEditCandidateModal(false)}
          onSave={() => mutate()}
        />
      )}

      {/* Reject Confirmation Modal */}
      {showRejectModal && (
        <RejectConfirmationModal
          candidateName={candidate.fullName}
          onConfirm={handleConfirmReject}
          onClose={() => setShowRejectModal(false)}
          isLoading={isUpdatingStatus}
        />
      )}

      {/* Attachment Upload Modal */}
      {showAttachmentUploadModal && (
        <AttachmentUploadModal
          applicationId={application.id}
          onClose={() => setShowAttachmentUploadModal(false)}
          onSuccess={async () => { await mutate(); }}
        />
      )}

      {/* Send Email Modal */}
      {showSendEmailModal && (
        <SendEmailModal
          applicationId={application.id}
          candidateName={candidate.fullName}
          candidateEmail={candidate.email}
          jobTitle={job.title}
          onClose={() => {
            setShowSendEmailModal(false);
            setPendingStageChange(null);
          }}
          onSuccess={() => {
            setShowSendEmailModal(false);
            setPendingStageChange(null);
            mutate();
            fetchCommunications(); // Refresh communication tab data
          }}
          isSending={isSendingEmail}
          setIsSending={setIsSendingEmail}
          application={application}
          currentUser={user}
          stageChangeContext={pendingStageChange}
        />
      )}

      {/* Schedule Interview Modal */}
      {showScheduleInterviewModal && (
        <ScheduleInterviewModal
          applicationId={application.id}
          candidateName={candidate.fullName}
          jobTitle={job.title}
          onClose={() => setShowScheduleInterviewModal(false)}
          onSuccess={() => {
            setShowScheduleInterviewModal(false);
            mutate();
          }}
          isScheduling={isSchedulingInterview}
          setIsScheduling={setIsSchedulingInterview}
        />
      )}

      {/* Reschedule Interview Modal */}
      {showRescheduleModal && interviewToReschedule && (
        <RescheduleInterviewModal
          applicationId={application.id}
          interview={interviewToReschedule}
          candidateName={candidate.fullName}
          jobTitle={job.title}
          onClose={() => {
            setShowRescheduleModal(false);
            setInterviewToReschedule(null);
          }}
          onSuccess={() => {
            setShowRescheduleModal(false);
            setInterviewToReschedule(null);
            mutate();
          }}
          isRescheduling={isRescheduling}
          setIsRescheduling={setIsRescheduling}
        />
      )}

      {/* Cancel Interview Confirmation Modal */}
      {showCancelInterviewModal && interviewToCancel && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4 p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-red-100 rounded-full">
                <AlertCircle className="h-6 w-6 text-red-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900">
                Cancel Interview
              </h3>
            </div>
            <p className="text-gray-600 mb-4">
              Are you sure you want to cancel the interview scheduled for{" "}
              <span className="font-medium text-gray-900">
                {formatFullDate(interviewToCancel.scheduledAt)}
              </span>
              ?
            </p>
            <p className="text-sm text-gray-500 mb-4">
              This action cannot be undone.
            </p>

            {/* Send cancellation email checkbox */}
            <label className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg mb-6 cursor-pointer hover:bg-gray-100 transition-colors">
              <input
                type="checkbox"
                checked={sendCancellationEmail}
                onChange={(e) => setSendCancellationEmail(e.target.checked)}
                className="h-4 w-4 text-green-600 border-gray-300 rounded focus:ring-green-500"
              />
              <div>
                <p className="text-sm font-medium text-gray-900">
                  Send cancellation email to candidate
                </p>
                <p className="text-xs text-gray-500">
                  Notify {candidate.fullName} about the interview cancellation
                </p>
              </div>
            </label>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowCancelInterviewModal(false);
                  setInterviewToCancel(null);
                }}
                disabled={isCancellingInterview}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium disabled:opacity-50"
              >
                Keep Interview
              </button>
              <button
                onClick={async () => {
                  setIsCancellingInterview(true);
                  try {
                    const res = await fetch(
                      `/api/interviews/${interviewToCancel.id}`,
                      {
                        method: "DELETE",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ sendEmail: sendCancellationEmail })
                      }
                    );
                    if (res.ok) {
                      setShowCancelInterviewModal(false);
                      setInterviewToCancel(null);
                      mutate();
                    }
                  } catch (error) {
                    console.error("Error cancelling interview:", error);
                  } finally {
                    setIsCancellingInterview(false);
                  }
                }}
                disabled={isCancellingInterview}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isCancellingInterview ? (
                  <>
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Cancelling...
                  </>
                ) : (
                  "Cancel Interview"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Microsoft Connection Required Modal */}
      {showMicrosoftWarning && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4 p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-amber-100 rounded-full">
                <AlertCircle className="h-6 w-6 text-amber-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900">
                Microsoft Account Required
              </h3>
            </div>
            <p className="text-gray-600 mb-6">
              To send emails to candidates, you need to connect your Microsoft Outlook account first.
              This allows us to send emails on your behalf with proper authentication.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowMicrosoftWarning(false)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium"
              >
                Cancel
              </button>
              <Link
                href="/dashboard/settings"
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-center"
                onClick={() => setShowMicrosoftWarning(false)}
              >
                Go to Settings
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
