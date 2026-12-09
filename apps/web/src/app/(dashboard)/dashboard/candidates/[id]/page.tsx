"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { clsx } from "clsx";
import useSWR from "swr";
import {
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  FileText,
  Calendar,
  Clock,
  ChevronDown,
  X,
  Paperclip,
  Send,
  Download,
  Tag,
  User,
  Briefcase,
  GraduationCap,
  Loader2,
  Linkedin,
  Globe,
  Plus,
  Users,
  Github,
  Upload,
  Trash2,
  Pencil,
} from "lucide-react";
import { DynamicEditCandidateModal } from "@/components/modals";
import { CandidateDetailSkeleton } from "@/components/ui/Skeleton";
import { getAvatarColor, getInitials } from "@/lib/shared-utils";
import { formatSource } from "@/lib/source-label";
import { useToast } from "@/contexts/ToastContext";
import { ATTACHMENT_ACCEPT, attachmentError } from "@/lib/attachment-types";
import TimelineTab from "./TimelineTab";
import { DocumentViewer } from "@/components/DocumentViewer";
import type {
  Application,
  CandidateResponse,
  CommunitiesResponse,
  TagsResponse,
} from "./types";
import {
  stages,
  candidateTabs,
  ensureAbsoluteUrl,
  isGitHubUrl,
  getFileDownloadUrl,
} from "./types";

interface CandidateDetailClientProps {
  initialData?: CandidateResponse | null;
}

export default function CandidateDetailClient() {
  const toast = useToast();
  const params = useParams();
  const candidateId = params.id as string;

  const [activeTab, setActiveTab] = useState("overview");
  const [newNote, setNewNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    consent: true,
    applicationFields: true,
    attachments: true,
    assessments: true,
    tags: true,
    communities: true,
  });

  // Community management state
  const [showCommunityDropdown, setShowCommunityDropdown] = useState(false);
  const [addingToCommunity, setAddingToCommunity] = useState<string | null>(null);
  const [removingFromCommunity, setRemovingFromCommunity] = useState<string | null>(null);

  // Attachment upload state
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const attachmentInputRef = useState<HTMLInputElement | null>(null);

  // Tag management state
  const [showTagDropdown, setShowTagDropdown] = useState(false);
  const [addingTag, setAddingTag] = useState<string | null>(null);
  const [removingTag, setRemovingTag] = useState<string | null>(null);

  // Edit modal state
  const [showEditModal, setShowEditModal] = useState(false);

  // SWR for instant data fetching with caching
  const { data: candidateData, mutate } = useSWR<CandidateResponse>(
    candidateId ? `/api/candidates/${candidateId}` : null,
    {
      dedupingInterval: 2000,
    }
  );

  const { data: communitiesData } = useSWR<CommunitiesResponse>("/api/communities", {
    revalidateOnFocus: false,
    dedupingInterval: 30000,
  });

  // Fetch available tags
  const { data: tagsData } = useSWR<TagsResponse>(
    candidateId ? `/api/candidates/${candidateId}/tags` : null,
    {
      revalidateOnFocus: false,
      dedupingInterval: 30000,
    }
  );

  const candidate = candidateData?.success ? candidateData.data : null;
  const error = candidateData && !candidateData.success ? candidateData.error : null;
  const allCommunities = communitiesData?.success ? communitiesData.data : [];
  const allTags = tagsData?.success ? tagsData.data : [];

  // Check if all applications are rejected - hide Add Note when all are rejected
  const allApplicationsRejected = (candidate?.applications?.length ?? 0) > 0 &&
    candidate?.applications?.every((app: Application) => app.status === "REJECTED");

  const handleAddToCommunity = async (communityId: string) => {
    setAddingToCommunity(communityId);
    try {
      const response = await fetch(`/api/communities/${communityId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId }),
      });
      const data = await response.json();
      if (data.success) {
        await mutate();
        setShowCommunityDropdown(false);
      } else {
        toast.error(data.error || "Couldn't add to the talent pool");
      }
    } catch (err) {
      console.error("Error adding to community:", err);
      toast.error("Couldn't add to the talent pool");
    } finally {
      setAddingToCommunity(null);
    }
  };

  const handleRemoveFromCommunity = async (communityId: string) => {
    setRemovingFromCommunity(communityId);
    try {
      const response = await fetch(
        `/api/communities/${communityId}/members?candidateId=${candidateId}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (data.success) {
        await mutate();
      }
    } catch (err) {
      console.error("Error removing from community:", err);
    } finally {
      setRemovingFromCommunity(null);
    }
  };

  // Attachment upload handler
  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const problem = attachmentError(file);
    if (problem) {
      toast.error(problem);
      e.target.value = "";
      return;
    }

    const totalAttachments = (candidate?.attachments.length || 0) + (candidate?.resumeUrl ? 1 : 0);
    if (totalAttachments >= 5) {
      toast.error("Maximum 5 attachments allowed per candidate");
      return;
    }

    setUploadingAttachment(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`/api/candidates/${candidateId}/attachments`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      if (data.success) {
        await mutate();
        toast.success("Attachment uploaded");
      } else {
        toast.error(data.error || "Failed to upload attachment");
      }
    } catch (err) {
      console.error("Error uploading attachment:", err);
      toast.error("Failed to upload attachment");
    } finally {
      setUploadingAttachment(false);
      e.target.value = "";
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!(await toast.confirm({ title: "Delete this attachment?", message: "The file will be removed for everyone on the team.", confirmLabel: "Delete", danger: true }))) return;

    try {
      const response = await fetch(
        `/api/candidates/${candidateId}/attachments?attachmentId=${attachmentId}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (data.success) {
        await mutate();
      }
    } catch (err) {
      console.error("Error deleting attachment:", err);
    }
  };

  // Tag management handlers
  const handleAddTag = async (tagId: string) => {
    setAddingTag(tagId);
    try {
      const response = await fetch(`/api/candidates/${candidateId}/tags`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tagId }),
      });
      const data = await response.json();
      if (data.success) {
        await mutate();
        setShowTagDropdown(false);
      } else {
        toast.error(data.error || "Failed to add tag");
      }
    } catch (err) {
      console.error("Error adding tag:", err);
    } finally {
      setAddingTag(null);
    }
  };

  const handleRemoveTag = async (tagId: string) => {
    setRemovingTag(tagId);
    try {
      const response = await fetch(
        `/api/candidates/${candidateId}/tags?tagId=${tagId}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (data.success) {
        await mutate();
      }
    } catch (err) {
      console.error("Error removing tag:", err);
    } finally {
      setRemovingTag(null);
    }
  };

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };


  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatFileSize = (bytes: number | null) => {
    if (!bytes) return "Unknown size";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getPrimaryApplication = () => {
    if (!candidate?.applications.length) return null;
    return candidate.applications[0];
  };

  const handleAddNote = async () => {
    if (!newNote.trim()) return;
    setAddingNote(true);

    try {
      const primaryApp = getPrimaryApplication();
      if (!primaryApp) {
        toast.error("No application found to add note to");
        return;
      }

      const response = await fetch(`/api/applications/${primaryApp.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newNote.trim() }),
      });

      const data = await response.json();
      if (data.success) {
        setNewNote("");
        mutate(); // Refresh to show the new note
      } else {
        toast.error(data.error || "Failed to add note");
      }
    } catch (err) {
      console.error("Error adding note:", err);
      toast.error("Failed to add note");
    } finally {
      setAddingNote(false);
    }
  };

  // Show skeleton while loading
  if (!candidateData) {
    return <CandidateDetailSkeleton />;
  }

  if (error || !candidate) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[calc(100vh-56px)]">
        <p className="text-gray-500 mb-4">{error || "Candidate not found"}</p>
        <Link
          href="/dashboard/candidates"
          className="text-primary hover:underline"
        >
          Back to Candidates
        </Link>
      </div>
    );
  }

  const primaryApp = getPrimaryApplication();

  return (
    <div className="min-h-[calc(100vh-56px)] bg-gray-50">
      {/* Header */}
      <div className="border-b border-gray-200 bg-white px-4 py-4 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center gap-3 sm:gap-4">
          <Link
            href="/dashboard/candidates"
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors" aria-label="Back to candidates">
            <ArrowLeft className="w-5 h-5 text-gray-500" />
          </Link>
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
            <div
              className={clsx(
                "h-12 w-12 shrink-0 sm:h-14 sm:w-14 rounded-full text-white flex items-center justify-center text-xl font-semibold",
                getAvatarColor(candidate.id)
              )}
            >
              {getInitials(candidate.fullName)}
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-semibold text-gray-800">{candidate.fullName}</h1>
              <div className="flex items-center gap-2 text-sm text-gray-500">
                {candidate.currentTitle || candidate.currentCompany ? (
                  <>
                    {candidate.currentTitle && <span>{candidate.currentTitle}</span>}
                    {candidate.currentTitle && candidate.currentCompany && (
                      <span className="text-gray-300">•</span>
                    )}
                    {candidate.currentCompany && <span>{candidate.currentCompany}</span>}
                  </>
                ) : (
                  <span>No current position</span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowEditModal(true)}
              className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-500 transition-colors hover:bg-gray-100 sm:px-4"
              aria-label="Edit candidate"
            >
              <Pencil className="w-4 h-4" />
              <span className="hidden sm:inline">Edit</span>
            </button>
            <a
              href={`mailto:${candidate.email}`}
              className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-500 transition-colors hover:bg-gray-100 sm:px-4"
              aria-label={`Email ${candidate.fullName}`}
            >
              <Mail className="w-4 h-4" />
              <span className="hidden sm:inline">Email</span>
            </a>
          </div>
        </div>

      </div>

      {/* Content */}
      <div className="flex flex-col lg:flex-row">
        {/* Main Content - Full width */}
        <div className="min-w-0 flex-1 p-4 sm:p-6">
          {/* Tabs */}
          <div className="mb-6 flex items-center gap-6 overflow-x-auto border-b border-gray-200">
            {candidateTabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={clsx(
                  "flex items-center gap-2 whitespace-nowrap border-b-2 pb-3 text-sm font-medium transition-colors",
                  activeTab === tab.key
                    ? "border-primary text-gray-800"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                )}
              >
                {tab.label}
                {tab.key === "applications" && candidate.applications.length > 0 && (
                  <span className="px-1.5 py-0.5 bg-primary text-white text-xs rounded-full">
                    {candidate.applications.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Overview Tab */}
          {activeTab === "overview" && (
            <div className="space-y-4">
              {/* CV first: it is the main thing recruiters read */}
              {candidate.resumeUrl || candidate.resumeStoragePath ? (
                <DocumentViewer
                  url={candidate.resumeUrl}
                  documentId={candidate.resumeUrl ? undefined : candidate.resumeStoragePath || undefined}
                  fileName={candidate.resumeFileName || undefined}
                  className="rounded-lg border border-gray-200 bg-white"
                  height="75vh"
                />
              ) : (
                <div className="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center">
                  <FileText className="mx-auto mb-3 h-8 w-8 text-gray-300" />
                  <p className="text-sm font-medium text-gray-800">No CV on file</p>
                  <p className="mt-1 text-sm text-gray-500">
                    When the candidate uploads a CV, it will appear here.
                  </p>
                </div>
              )}

              {/* Skills */}
              {candidate.skills.length > 0 && (
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <h3 className="text-sm font-medium text-gray-800 mb-3">Skills</h3>
                  <div className="flex flex-wrap gap-2">
                    {candidate.skills.map((skill, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 bg-gray-100 text-gray-700 text-sm rounded-full"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Experience */}
              {candidate.experience && candidate.experience.length > 0 && (
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <h3 className="text-sm font-medium text-gray-800 mb-3 flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-gray-500" />
                    Experience
                  </h3>
                  <div className="space-y-4">
                    {candidate.experience.map((exp) => (
                      <div key={exp.id} className="border-l-2 border-gray-200 pl-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-sm font-medium text-gray-800">{exp.title}</p>
                            <p className="text-sm text-gray-500">{exp.company}</p>
                          </div>
                          {exp.isCurrent && (
                            <span className="px-2 py-0.5 text-xs font-medium bg-emerald-100 text-emerald-700 rounded-full">
                              Current
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-400 mt-1">
                          {exp.startDate ? formatDate(exp.startDate) : ""}
                          {exp.startDate && (exp.endDate || exp.isCurrent) ? " - " : ""}
                          {exp.isCurrent ? "Present" : exp.endDate ? formatDate(exp.endDate) : ""}
                          {exp.location && ` • ${exp.location}`}
                        </p>
                        {exp.description && (
                          <p className="text-sm text-gray-500 mt-2">{exp.description}</p>
                        )}
                        {exp.achievements && exp.achievements.length > 0 && (
                          <ul className="mt-2 space-y-1">
                            {exp.achievements.map((achievement, idx) => (
                              <li key={idx} className="text-sm text-gray-500 flex items-start gap-2">
                                <span className="text-gray-400 mt-1.5">•</span>
                                {achievement}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Education */}
              {candidate.education && candidate.education.length > 0 && (
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <h3 className="text-sm font-medium text-gray-800 mb-3 flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-gray-500" />
                    Education
                  </h3>
                  <div className="space-y-4">
                    {candidate.education.map((edu) => (
                      <div key={edu.id} className="border-l-2 border-gray-200 pl-4">
                        <p className="text-sm font-medium text-gray-800">{edu.institution}</p>
                        {(edu.degree || edu.field) && (
                          <p className="text-sm text-gray-500">
                            {edu.degree}
                            {edu.degree && edu.field && " in "}
                            {edu.field}
                          </p>
                        )}
                        <p className="text-xs text-gray-400 mt-1">
                          {edu.startDate ? formatDate(edu.startDate) : ""}
                          {edu.startDate && edu.endDate ? " - " : ""}
                          {edu.endDate ? formatDate(edu.endDate) : ""}
                          {edu.grade && ` • ${edu.grade}`}
                        </p>
                        {edu.achievements && edu.achievements.length > 0 && (
                          <ul className="mt-2 space-y-1">
                            {edu.achievements.map((achievement, idx) => (
                              <li key={idx} className="text-sm text-gray-500 flex items-start gap-2">
                                <span className="text-gray-400 mt-1.5">•</span>
                                {achievement}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          )}

          {/* Timeline Tab */}
          {activeTab === "timeline" && (
            <TimelineTab events={candidate.timeline || []} />
          )}

          {/* Applications Tab */}
          {activeTab === "applications" && (
            <div className="space-y-4">
              {candidate.applications.length === 0 ? (
                <div className="bg-white border border-gray-200 rounded-lg p-8 text-center">
                  <p className="text-gray-500">No applications yet</p>
                </div>
              ) : (
                candidate.applications.map((app) => {
                  const isRejected = app.status === "REJECTED";
                  const currentStage = stages.find((s) => s.key === app.status);
                  const currentStep = currentStage?.step || 0;
                  const getStageStatus = (step: number) => {
                    if (isRejected) return "rejected";
                    if (step < currentStep) return "completed";
                    if (step === currentStep) return "active";
                    return "pending";
                  };
                  // Determine source display - check if recruiter added
                  const sourceUpper = (app.source || "").toUpperCase();
                  const isDirectApply = sourceUpper === "DIRECT_APPLY" || sourceUpper === "CAREER_PAGE" || sourceUpper === "DIRECT";
                  const isRecruiterAdded = sourceUpper === "RECRUITER" || sourceUpper === "DIRECT ADD";

                  let sourceText = "Unknown";
                  if (isDirectApply) {
                    sourceText = "Direct Apply";
                  } else if (isRecruiterAdded && app.addedBy) {
                    // Use application's addedBy (who added this specific application)
                    sourceText = `Added by ${app.addedBy.fullName}`;
                  } else if (isRecruiterAdded && candidate.addedBy) {
                    // Fallback to candidate's addedBy (for existing data without app.addedBy)
                    sourceText = `Added by ${candidate.addedBy.fullName}`;
                  } else if (isRecruiterAdded) {
                    sourceText = "Added by Recruiter";
                  } else if (app.source) {
                    sourceText = app.source;
                  }

                  return (
                    <div
                      key={app.id}
                      className="bg-white border border-gray-200 rounded-lg p-4"
                    >
                      {/* Single row: Job info + Pipeline */}
                      <div className="flex items-center justify-between gap-4">
                        {/* Left: Job info */}
                        <div className="min-w-0 flex-shrink">
                          <Link
                            href={`/dashboard/jobs/${app.job.id}`}
                            className="text-sm font-medium text-gray-800 hover:text-primary"
                          >
                            {app.job.title}
                          </Link>
                          <p className="text-xs text-gray-500">
                            {app.job.department || "General"} • {app.job.location} • {sourceText} • {formatDate(app.createdAt)}
                          </p>
                        </div>

                        {/* Right: Pipeline */}
                        <div className="flex items-center gap-4 flex-shrink-0">
                          {/* Pipeline Progress Bar or Rejected Badge */}
                          {isRejected ? (
                            <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide rounded-full bg-primary-600 text-white">
                              REJECTED
                            </div>
                          ) : (
                            <div className="flex items-center gap-0">
                              {stages.map((stage, index) => {
                                const status = getStageStatus(stage.step);
                                return (
                                  <div key={stage.key} className="flex items-center">
                                    <div className={clsx(
                                      "px-2 py-1 text-[9px] font-semibold uppercase tracking-wide",
                                      index === 0 && "rounded-l-full",
                                      index === stages.length - 1 && "rounded-r-full",
                                      status === "active" && "bg-primary text-white",
                                      status === "completed" && "bg-emerald-600 text-white",
                                      status === "pending" && "bg-gray-100 text-gray-400"
                                    )}>
                                      {stage.label}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Interviews Tab */}
          {activeTab === "interviews" && (
            <div className="space-y-4">
              {candidate.applications.flatMap((app) => app.interviews).length === 0 ? (
                <div className="bg-white border border-gray-200 rounded-lg p-8 text-center">
                  <p className="text-gray-500">No interviews scheduled</p>
                </div>
              ) : (
                candidate.applications.flatMap((app) =>
                  app.interviews.map((interview) => (
                    <div
                      key={interview.id}
                      className="bg-white border border-gray-200 rounded-lg p-4"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <p className="text-sm font-medium text-gray-800">
                            {interview.type.replace(/_/g, " ")}
                          </p>
                          <p className="text-xs text-gray-500">
                            for {app.job.title}
                          </p>
                        </div>
                        <span
                          className={clsx(
                            "px-2.5 py-1 text-xs font-medium rounded-full",
                            interview.status === "COMPLETED" && "bg-emerald-100 text-emerald-700",
                            interview.status === "SCHEDULED" && "bg-blue-100 text-blue-600",
                            interview.status === "CANCELLED" && "bg-primary-100 text-primary-600"
                          )}
                        >
                          {interview.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-gray-500">
                        <div className="flex items-center gap-1">
                          <Calendar className="w-4 h-4" />
                          {formatDate(interview.scheduledAt)}
                        </div>
                        <div className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          {new Date(interview.scheduledAt).toLocaleTimeString("en-US", {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </div>
                      </div>
                    </div>
                  ))
                )
              )}
            </div>
          )}

          {/* Notes Tab */}
          {activeTab === "notes" && (
            <div>
              {/* Add Note - Hidden when all applications are rejected */}
              {!allApplicationsRejected && (
                <div className="bg-white border border-gray-200 rounded-lg p-4 mb-4">
                  <textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Add a note..."
                    className="w-full h-24 p-3 border border-gray-200 rounded-lg text-sm placeholder:text-gray-400 focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none resize-none"
                  />
                  <div className="flex items-center justify-end mt-3">
                    <button
                      onClick={handleAddNote}
                      disabled={!newNote.trim() || addingNote}
                      className="flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50"
                    >
                      {addingNote ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      Add Note
                    </button>
                  </div>
                </div>
              )}

              {/* Notes List */}
              <div className="space-y-3">
                {candidate.applications.flatMap((app) =>
                  app.notes.map((note) => (
                    <div
                      key={note.id}
                      className="bg-white border border-gray-200 rounded-lg p-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center text-xs font-semibold">
                          {getInitials(note.user.fullName)}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <p className="text-sm font-medium text-gray-800">
                              {note.user.fullName}
                            </p>
                            <span className="text-xs text-gray-500">
                              {formatDate(note.createdAt)}
                            </span>
                          </div>
                          <p className="text-sm text-gray-500">{note.content}</p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <div className="order-first w-full shrink-0 border-b border-gray-200 bg-white p-4 sm:p-6 lg:order-none lg:ml-auto lg:w-[340px] lg:border-b-0 lg:border-l">
          {/* Applicant Card */}
          <div className="mb-6 pb-6 border-b border-gray-200">
            <div className="flex items-center gap-3 mb-4">
              <div
                className={clsx(
                  "w-12 h-12 rounded-full text-white flex items-center justify-center text-lg font-semibold",
                  getAvatarColor(candidate.id)
                )}
              >
                {getInitials(candidate.fullName)}
              </div>
              <div className="flex-1">
                <h3 className="text-base font-semibold text-gray-800">{candidate.fullName}</h3>
                <p className="text-xs text-gray-500">
                  {`Source: ${formatSource(candidate.source)}`}
                </p>
              </div>
            </div>

            {/* Contact Info */}
            <div className="space-y-2 mb-4">
              <a
                href={`mailto:${candidate.email}`}
                className="flex items-center gap-2 text-sm text-blue-600 hover:underline"
              >
                <Mail className="w-4 h-4" />
                {candidate.email}
              </a>
              {candidate.phone && (
                <a
                  href={`tel:${candidate.phone}`}
                  className="flex items-center gap-2 text-sm text-blue-600 hover:underline"
                >
                  <Phone className="w-4 h-4" />
                  {candidate.phone}
                </a>
              )}
              {candidate.location && (
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <MapPin className="w-4 h-4" />
                  {candidate.location}
                </div>
              )}
              {candidate.linkedinUrl && (
                <a
                  href={ensureAbsoluteUrl(candidate.linkedinUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-sm text-blue-600 hover:underline"
                >
                  <Linkedin className="w-4 h-4" />
                  LinkedIn Profile
                </a>
              )}
              {candidate.portfolioUrl && (
                <a
                  href={ensureAbsoluteUrl(candidate.portfolioUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-sm text-blue-600 hover:underline"
                >
                  {isGitHubUrl(candidate.portfolioUrl) ? (
                    <>
                      <Github className="w-4 h-4" />
                      GitHub
                    </>
                  ) : (
                    <>
                      <Globe className="w-4 h-4" />
                      Website
                    </>
                  )}
                </a>
              )}
            </div>
          </div>

          {/* Application Fields */}
          <div className="mb-4">
            <button
              onClick={() => toggleSection("applicationFields")}
              className="w-full flex items-center justify-between py-2"
            >
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-800">Details</span>
              </div>
              <ChevronDown
                className={clsx(
                  "w-4 h-4 text-gray-500 transition-transform",
                  expandedSections.applicationFields && "rotate-180"
                )}
              />
            </button>
            {expandedSections.applicationFields && (
              <div className="mt-2 space-y-3">
                {candidate.currentCompany && (
                  <div className="flex items-start gap-2">
                    <Briefcase className="w-4 h-4 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-xs text-gray-500">Current Company</p>
                      <p className="text-sm text-gray-800">{candidate.currentCompany}</p>
                    </div>
                  </div>
                )}
                {candidate.currentTitle && (
                  <div className="flex items-start gap-2">
                    <User className="w-4 h-4 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-xs text-gray-500">Current Title</p>
                      <p className="text-sm text-gray-800">{candidate.currentTitle}</p>
                    </div>
                  </div>
                )}
                {candidate.experienceYears !== null && (
                  <div className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-xs text-gray-500">Experience</p>
                      <p className="text-sm text-gray-800">{candidate.experienceYears} years</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Attachments */}
          <div className="mb-4">
            <button
              onClick={() => toggleSection("attachments")}
              className="w-full flex items-center justify-between py-2"
            >
              <div className="flex items-center gap-2">
                <Paperclip className="w-4 h-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-800">Attachments</span>
                <span className="px-1.5 py-0.5 bg-gray-100 text-gray-500 text-xs rounded-full">
                  {candidate.attachments.length + (candidate.resumeUrl ? 1 : 0)}
                </span>
              </div>
              <ChevronDown
                className={clsx(
                  "w-4 h-4 text-gray-500 transition-transform",
                  expandedSections.attachments && "rotate-180"
                )}
              />
            </button>
            {expandedSections.attachments && (
              <div className="mt-2 space-y-2">
                {/* Show resume from resumeUrl if exists */}
                {candidate.resumeUrl && (
                  <a
                    href={getFileDownloadUrl(candidate.resumeUrl, candidate.resumeStoragePath)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50"
                  >
                    <FileText className="w-5 h-5 text-red-500" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-800 truncate">
                        {candidate.resumeFileName || "Resume"}
                      </p>
                      <p className="text-xs text-gray-500">CV/Resume</p>
                    </div>
                    <Download className="w-4 h-4 text-gray-500" />
                  </a>
                )}
                {/* Show other attachments with delete option */}
                {candidate.attachments.map((attachment) => (
                  <div
                    key={attachment.id}
                    className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 group"
                  >
                    <FileText className="w-5 h-5 text-red-500" />
                    <a
                      href={getFileDownloadUrl(attachment.fileUrl, attachment.storagePath)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-w-0"
                    >
                      <p className="text-sm text-gray-800 truncate">{attachment.fileName}</p>
                      <p className="text-xs text-gray-500">{formatFileSize(attachment.fileSize)}</p>
                    </a>
                    <a
                      href={getFileDownloadUrl(attachment.fileUrl, attachment.storagePath)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 hover:bg-gray-100 rounded"
                    >
                      <Download className="w-4 h-4 text-gray-500" />
                    </a>
                    <button
                      onClick={() => handleDeleteAttachment(attachment.id)}
                      className="p-1 hover:bg-primary-100 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Delete attachment"
                    >
                      <Trash2 className="w-4 h-4 text-red-500" />
                    </button>
                  </div>
                ))}
                {/* Show no attachments message if neither resume nor attachments exist */}
                {!candidate.resumeUrl && candidate.attachments.length === 0 && (
                  <p className="text-sm text-gray-400">No attachments</p>
                )}
                {/* Upload button - only show if under 5 attachments */}
                {(candidate.attachments.length + (candidate.resumeUrl ? 1 : 0)) < 5 && (
                  <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-primary hover:bg-gray-50 transition-colors">
                    <input
                      type="file"
                      className="hidden"
                      accept={ATTACHMENT_ACCEPT}
                      onChange={handleAttachmentUpload}
                      disabled={uploadingAttachment}
                    />
                    {uploadingAttachment ? (
                      <Loader2 className="w-4 h-4 text-gray-500 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4 text-gray-500" />
                    )}
                    <span className="text-sm text-gray-500">
                      {uploadingAttachment ? "Uploading..." : "Upload attachment"}
                    </span>
                  </label>
                )}
              </div>
            )}
          </div>

          {/* Tags */}
          <div className="mb-4">
            <button
              onClick={() => toggleSection("tags")}
              className="w-full flex items-center justify-between py-2"
            >
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-800">Tags</span>
              </div>
              <ChevronDown
                className={clsx(
                  "w-4 h-4 text-gray-500 transition-transform",
                  expandedSections.tags && "rotate-180"
                )}
              />
            </button>
            {expandedSections.tags && (
              <div className="mt-2">
                <div className="flex flex-wrap gap-2 mb-2">
                  {candidate.tags.length === 0 ? (
                    <p className="text-sm text-gray-400">No tags</p>
                  ) : (
                    candidate.tags.map((tag) => (
                      <span
                        key={tag.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full text-white group"
                        style={{ backgroundColor: tag.color }}
                      >
                        {tag.name}
                        <button
                          onClick={() => handleRemoveTag(tag.id)}
                          disabled={removingTag === tag.id}
                          className="ml-1 hover:bg-white/20 rounded-full p-0.5"
                          title="Remove tag"
                        >
                          {removingTag === tag.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <X className="w-3 h-3" />
                          )}
                        </button>
                      </span>
                    ))
                  )}
                </div>
                {/* Add Tag Button */}
                <div className="relative">
                  <button
                    onClick={() => setShowTagDropdown(!showTagDropdown)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full border border-dashed border-gray-300 text-gray-500 hover:border-primary hover:text-primary transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    Add Tag
                  </button>
                  {showTagDropdown && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setShowTagDropdown(false)}
                      />
                      <div className="absolute left-0 bottom-full mb-1 w-48 bg-white border border-gray-200 rounded-lg shadow-lg z-20 py-1 max-h-48 overflow-y-auto">
                        {(() => {
                          const taggedIds = new Set(candidate.tags.map((t) => t.id));
                          const availableTags = allTags.filter(
                            (t) => !taggedIds.has(t.id)
                          );
                          if (availableTags.length === 0) {
                            return (
                              <p className="px-3 py-2 text-sm text-gray-500 text-center">
                                {allTags.length === 0
                                  ? "Loading tags..."
                                  : "All tags applied"}
                              </p>
                            );
                          }
                          return availableTags.map((tag) => (
                            <button
                              key={tag.id}
                              onClick={() => handleAddTag(tag.id)}
                              disabled={addingTag === tag.id}
                              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-800 hover:bg-gray-50 disabled:opacity-50"
                            >
                              <div
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: tag.color }}
                              />
                              <span className="truncate">{tag.name}</span>
                              {addingTag === tag.id && (
                                <Loader2 className="w-3 h-3 animate-spin ml-auto" />
                              )}
                            </button>
                          ));
                        })()}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Communities */}
          <div className="mb-4">
            <button
              onClick={() => toggleSection("communities")}
              className="w-full flex items-center justify-between py-2"
            >
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-800">Talent pools</span>
              </div>
              <ChevronDown
                className={clsx(
                  "w-4 h-4 text-gray-500 transition-transform",
                  expandedSections.communities && "rotate-180"
                )}
              />
            </button>
            {expandedSections.communities && (
              <div className="mt-2">
                <div className="flex flex-wrap gap-2 mb-2">
                  {candidate.communities.length === 0 ? (
                    <p className="text-sm text-gray-400">Not in any talent pool</p>
                  ) : (
                    candidate.communities.map((community) => (
                      <span
                        key={community.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full text-white group"
                        style={{ backgroundColor: community.color }}
                      >
                        <Link
                          href="/dashboard/communities"
                          className="hover:underline"
                        >
                          {community.name}
                        </Link>
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            handleRemoveFromCommunity(community.id);
                          }}
                          disabled={removingFromCommunity === community.id}
                          className="ml-1 hover:bg-white/20 rounded-full p-0.5"
                          title="Remove from talent pool"
                        >
                          {removingFromCommunity === community.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <X className="w-3 h-3" />
                          )}
                        </button>
                      </span>
                    ))
                  )}
                </div>
                {/* Add to Community Button */}
                <div className="relative">
                  <button
                    onClick={() => setShowCommunityDropdown(!showCommunityDropdown)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full border border-dashed border-gray-300 text-gray-500 hover:border-primary hover:text-primary transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    Add to Community
                  </button>
                  {showCommunityDropdown && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setShowCommunityDropdown(false)}
                      />
                      <div className="absolute left-0 bottom-full mb-1 w-48 bg-white border border-gray-200 rounded-lg shadow-lg z-20 py-1 max-h-48 overflow-y-auto">
                        {(() => {
                          const memberOfIds = new Set(candidate.communities.map((c) => c.id));
                          const availableCommunities = allCommunities.filter(
                            (c) => !memberOfIds.has(c.id)
                          );
                          if (availableCommunities.length === 0) {
                            return (
                              <p className="px-3 py-2 text-sm text-gray-500 text-center">
                                {allCommunities.length === 0
                                  ? "No talent pools yet"
                                  : "Already in every talent pool"}
                              </p>
                            );
                          }
                          return availableCommunities.map((community) => (
                            <button
                              key={community.id}
                              onClick={() => handleAddToCommunity(community.id)}
                              disabled={addingToCommunity === community.id}
                              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-800 hover:bg-gray-50 disabled:opacity-50"
                            >
                              <div
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: community.color }}
                              />
                              <span className="truncate">{community.name}</span>
                              {addingToCommunity === community.id && (
                                <Loader2 className="w-3 h-3 animate-spin ml-auto" />
                              )}
                            </button>
                          ));
                        })()}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Candidate Modal */}
      {candidate && (
        <DynamicEditCandidateModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          candidate={{
            id: candidate.id,
            fullName: candidate.fullName,
            email: candidate.email,
            phone: candidate.phone,
            location: candidate.location,
            linkedinUrl: candidate.linkedinUrl,
            portfolioUrl: candidate.portfolioUrl,
            skills: candidate.skills,
            experience: candidate.experience?.map((exp: {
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
              title: exp.title,
              company: exp.company,
              location: exp.location,
              startDate: exp.startDate,
              endDate: exp.endDate,
              isCurrent: exp.isCurrent,
              description: exp.description,
            })) || [],
            education: candidate.education?.map((edu: {
              id: string;
              institution: string;
              degree: string | null;
              field: string | null;
              startDate: string | null;
              endDate: string | null;
              grade: string | null;
            }) => ({
              id: edu.id,
              institution: edu.institution,
              degree: edu.degree,
              field: edu.field,
              startDate: edu.startDate,
              endDate: edu.endDate,
              grade: edu.grade,
            })) || [],
          }}
          onSuccess={() => mutate()}
        />
      )}
    </div>
  );
}
