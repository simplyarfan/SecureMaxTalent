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
  ChevronRight,
  ChevronDown,
  Check,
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
  UserPlus,
  ArrowRight,
  XCircle,
  CheckCircle,
  MessageSquare,
  Activity,
} from "lucide-react";

// Helper to ensure URLs have proper protocol for external links
const ensureAbsoluteUrl = (url: string | null): string => {
  if (!url) return "";
  const trimmed = url.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return `https://${trimmed}`;
};

// Helper to detect if a URL is a GitHub link
const isGitHubUrl = (url: string | null): boolean => {
  if (!url) return false;
  return url.toLowerCase().includes("github.com");
};
import { CandidateDetailSkeleton } from "@/components/ui/Skeleton";

interface Community {
  id: string;
  name: string;
  color: string;
}

interface Application {
  id: string;
  jobId: string;
  status: string;
  matchScore: number | null;
  source: string | null;
  createdAt: string;
  job: {
    id: string;
    title: string;
    department: string | null;
    location: string;
  };
  interviews: {
    id: string;
    type: string;
    scheduledAt: string;
    status: string;
    interviewer?: { fullName: string };
  }[];
  notes: {
    id: string;
    content: string;
    createdAt: string;
    user: { id: string; fullName: string; avatarUrl: string | null };
  }[];
  addedBy?: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  } | null;
}

interface Experience {
  id: string;
  title: string;
  company: string;
  location: string | null;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  description: string | null;
  achievements: string[];
  skills: string[];
}

interface Education {
  id: string;
  institution: string;
  degree: string | null;
  field: string | null;
  startDate: string | null;
  endDate: string | null;
  grade: string | null;
  achievements: string[];
}

interface CandidateData {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  location: string | null;
  resumeUrl: string | null;
  resumeFileName: string | null;
  linkedinUrl: string | null;
  portfolioUrl: string | null;
  skills: string[];
  experienceYears: number | null;
  currentTitle: string | null;
  currentCompany: string | null;
  source: string | null;
  createdAt: string;
  addedBy: { id: string; fullName: string; role: string } | null;
  applications: Application[];
  experience: Experience[];
  education: Education[];
  tags: { id: string; name: string; color: string }[];
  communities: { id: string; name: string; color: string }[];
  attachments: {
    id: string;
    fileName: string;
    fileType: string | null;
    fileSize: number | null;
    fileUrl: string;
  }[];
  assessments: {
    id: string;
    overallScore: number | null;
    completedAt: string;
    assessment: { name: string };
  }[];
  timeline?: TimelineEvent[];
}

// Pipeline stages
const stages = [
  { key: "NEW", label: "NEW", step: 1 },
  { key: "SCREENING", label: "SCREENING", step: 2 },
  { key: "INTERVIEW", label: "INTERVIEW", step: 3 },
  { key: "OFFER", label: "OFFER", step: 4 },
  { key: "HIRED", label: "HIRED", step: 5 },
];

// Tabs configuration
const candidateTabs = [
  { key: "overview", label: "Overview" },
  { key: "timeline", label: "Timeline" },
  { key: "applications", label: "Applications" },
  { key: "interviews", label: "Interviews" },
  { key: "notes", label: "Notes" },
];

const avatarColors = [
  "bg-[#DC2626]",
  "bg-[#6366F1]",
  "bg-[#F59E0B]",
  "bg-[#EF4444]",
  "bg-[#8B5CF6]",
  "bg-[#EC4899]",
  "bg-[#10B981]",
  "bg-[#3B82F6]",
];

interface CandidateResponse {
  success: boolean;
  data: CandidateData;
  error?: string;
}

interface CommunitiesResponse {
  success: boolean;
  data: Community[];
}

// Timeline types
interface TimelineEvent {
  id: string;
  type: string;
  title: string;
  description: string;
  timestamp: string;
  icon: string;
  iconBg: string;
  iconColor: string;
  user?: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  };
  metadata?: Record<string, unknown>;
}

interface TimelineResponse {
  success: boolean;
  data: TimelineEvent[];
  error?: string;
}

// Icon component mapper for timeline
const TimelineIconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  UserPlus,
  Briefcase,
  Calendar,
  ArrowRight,
  XCircle,
  CheckCircle,
  MessageSquare,
  Activity,
  Send,
};

// Timeline Tab Component
function TimelineTab({ events }: { events: TimelineEvent[] }) {

  const formatTimelineDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return `Today at ${date.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      })}`;
    } else if (diffDays === 1) {
      return `Yesterday at ${date.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      })}`;
    } else if (diffDays < 7) {
      return `${diffDays} days ago`;
    } else {
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
  };

  if (events.length === 0) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-lg p-8 text-center">
        <Activity className="w-8 h-8 text-[#9CA3AF] mx-auto mb-2" />
        <p className="text-[#6B7280]">No timeline events yet</p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-lg p-6">
      <h3 className="text-sm font-medium text-[#1F2937] mb-4 flex items-center gap-2">
        <Activity className="w-4 h-4 text-[#6B7280]" />
        Activity Timeline
      </h3>
      <div className="relative">
        {/* Timeline line */}
        <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-[#E5E7EB]" />

        <div className="space-y-4">
          {events.map((event, index) => {
            const IconComponent = TimelineIconMap[event.icon] || Activity;
            return (
              <div key={event.id} className="relative flex items-start gap-4 pl-0">
                {/* Icon circle */}
                <div
                  className={clsx(
                    "relative z-10 w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                    event.iconBg
                  )}
                >
                  <IconComponent className={clsx("w-4 h-4", event.iconColor)} />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 pt-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-medium text-[#1F2937]">
                      {event.title}
                    </p>
                    <span className="text-xs text-[#9CA3AF]">
                      {formatTimelineDate(event.timestamp)}
                    </span>
                  </div>
                  <p className="text-sm text-[#6B7280] mt-0.5">
                    {event.description}
                  </p>
                  {event.user && (
                    <p className="text-xs text-[#9CA3AF] mt-1">
                      by {event.user.fullName}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function CandidateDetailPage() {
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

  // SWR for instant data fetching with caching
  const { data: candidateData, mutate } = useSWR<CandidateResponse>(
    candidateId ? `/api/candidates/${candidateId}` : null,
    {
      revalidateOnFocus: true,
      dedupingInterval: 2000,
    }
  );

  const { data: communitiesData } = useSWR<CommunitiesResponse>("/api/communities", {
    revalidateOnFocus: false,
    dedupingInterval: 30000,
  });

  // Fetch available tags
  interface TagsResponse {
    success: boolean;
    data: { id: string; name: string; color: string }[];
  }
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
        alert(data.error || "Failed to add to community");
      }
    } catch (err) {
      console.error("Error adding to community:", err);
      alert("Failed to add to community");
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

    const totalAttachments = (candidate?.attachments.length || 0) + (candidate?.resumeUrl ? 1 : 0);
    if (totalAttachments >= 5) {
      alert("Maximum 5 attachments allowed per candidate");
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
      } else {
        alert(data.error || "Failed to upload attachment");
      }
    } catch (err) {
      console.error("Error uploading attachment:", err);
      alert("Failed to upload attachment");
    } finally {
      setUploadingAttachment(false);
      e.target.value = "";
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!confirm("Are you sure you want to delete this attachment?")) return;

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
        alert(data.error || "Failed to add tag");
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

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const getAvatarColor = (id: string) => {
    const index = id.charCodeAt(id.length - 1) % avatarColors.length;
    return avatarColors[index];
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
        alert("No application found to add note to");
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
        alert(data.error || "Failed to add note");
      }
    } catch (err) {
      console.error("Error adding note:", err);
      alert("Failed to add note");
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
        <p className="text-[#6B7280] mb-4">{error || "Candidate not found"}</p>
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
    <div className="min-h-[calc(100vh-56px)] bg-[#F9FAFB]">
      {/* Header */}
      <div className="bg-white border-b border-[#E5E7EB] px-6 py-4">
        <div className="flex items-center gap-4 mb-4">
          <Link
            href="/dashboard/candidates"
            className="p-2 hover:bg-[#F3F4F6] rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-[#6B7280]" />
          </Link>
          <div className="flex items-center gap-4 flex-1">
            <div
              className={clsx(
                "w-14 h-14 rounded-full text-white flex items-center justify-center text-xl font-semibold",
                getAvatarColor(candidate.id)
              )}
            >
              {getInitials(candidate.fullName)}
            </div>
            <div>
              <h1 className="text-xl font-semibold text-[#1F2937]">{candidate.fullName}</h1>
              <div className="flex items-center gap-2 text-sm text-[#6B7280]">
                {candidate.currentTitle || candidate.currentCompany ? (
                  <>
                    {candidate.currentTitle && <span>{candidate.currentTitle}</span>}
                    {candidate.currentTitle && candidate.currentCompany && (
                      <span className="text-[#D1D5DB]">•</span>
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
            <a
              href={`mailto:${candidate.email}`}
              className="flex items-center gap-2 px-4 py-2 border border-[#E5E7EB] text-[#6B7280] text-sm font-medium rounded-lg hover:bg-[#F3F4F6] transition-colors"
            >
              <Mail className="w-4 h-4" />
              Email
            </a>
          </div>
        </div>

      </div>

      {/* Content */}
      <div className="flex">
        {/* Main Content - Full width */}
        <div className="flex-1 p-6">
          {/* Tabs */}
          <div className="flex items-center gap-6 border-b border-[#E5E7EB] mb-6">
            {candidateTabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={clsx(
                  "pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2",
                  activeTab === tab.key
                    ? "border-primary text-[#1F2937]"
                    : "border-transparent text-[#6B7280] hover:text-[#1F2937]"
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
              {/* Skills */}
              {candidate.skills.length > 0 && (
                <div className="bg-white border border-[#E5E7EB] rounded-lg p-4">
                  <h3 className="text-sm font-medium text-[#1F2937] mb-3">Skills</h3>
                  <div className="flex flex-wrap gap-2">
                    {candidate.skills.map((skill, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 bg-[#F3F4F6] text-[#374151] text-sm rounded-full"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Experience */}
              {candidate.experience && candidate.experience.length > 0 && (
                <div className="bg-white border border-[#E5E7EB] rounded-lg p-4">
                  <h3 className="text-sm font-medium text-[#1F2937] mb-3 flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-[#6B7280]" />
                    Experience
                  </h3>
                  <div className="space-y-4">
                    {candidate.experience.map((exp) => (
                      <div key={exp.id} className="border-l-2 border-[#E5E7EB] pl-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-sm font-medium text-[#1F2937]">{exp.title}</p>
                            <p className="text-sm text-[#6B7280]">{exp.company}</p>
                          </div>
                          {exp.isCurrent && (
                            <span className="px-2 py-0.5 text-xs font-medium bg-[#D1FAE5] text-[#059669] rounded-full">
                              Current
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#9CA3AF] mt-1">
                          {exp.startDate ? formatDate(exp.startDate) : ""}
                          {exp.startDate && (exp.endDate || exp.isCurrent) ? " - " : ""}
                          {exp.isCurrent ? "Present" : exp.endDate ? formatDate(exp.endDate) : ""}
                          {exp.location && ` • ${exp.location}`}
                        </p>
                        {exp.description && (
                          <p className="text-sm text-[#6B7280] mt-2">{exp.description}</p>
                        )}
                        {exp.achievements && exp.achievements.length > 0 && (
                          <ul className="mt-2 space-y-1">
                            {exp.achievements.map((achievement, idx) => (
                              <li key={idx} className="text-sm text-[#6B7280] flex items-start gap-2">
                                <span className="text-[#9CA3AF] mt-1.5">•</span>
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
                <div className="bg-white border border-[#E5E7EB] rounded-lg p-4">
                  <h3 className="text-sm font-medium text-[#1F2937] mb-3 flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-[#6B7280]" />
                    Education
                  </h3>
                  <div className="space-y-4">
                    {candidate.education.map((edu) => (
                      <div key={edu.id} className="border-l-2 border-[#E5E7EB] pl-4">
                        <p className="text-sm font-medium text-[#1F2937]">{edu.institution}</p>
                        {(edu.degree || edu.field) && (
                          <p className="text-sm text-[#6B7280]">
                            {edu.degree}
                            {edu.degree && edu.field && " in "}
                            {edu.field}
                          </p>
                        )}
                        <p className="text-xs text-[#9CA3AF] mt-1">
                          {edu.startDate ? formatDate(edu.startDate) : ""}
                          {edu.startDate && edu.endDate ? " - " : ""}
                          {edu.endDate ? formatDate(edu.endDate) : ""}
                          {edu.grade && ` • ${edu.grade}`}
                        </p>
                        {edu.achievements && edu.achievements.length > 0 && (
                          <ul className="mt-2 space-y-1">
                            {edu.achievements.map((achievement, idx) => (
                              <li key={idx} className="text-sm text-[#6B7280] flex items-start gap-2">
                                <span className="text-[#9CA3AF] mt-1.5">•</span>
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
                <div className="bg-white border border-[#E5E7EB] rounded-lg p-8 text-center">
                  <p className="text-[#6B7280]">No applications yet</p>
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
                  const score = app.matchScore || 0;
                  const getBlockColor = (block: number) => {
                    if (block > score) return "bg-[#E5E7EB]";
                    if (score === 1) return "bg-[#DC2626]";
                    if (score === 2) return "bg-[#F97316]";
                    if (score === 3) return "bg-[#EAB308]";
                    if (score === 4) return "bg-[#22C55E]";
                    if (score === 5) return "bg-[#15803D]";
                    return "bg-[#E5E7EB]";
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
                      className="bg-white border border-[#E5E7EB] rounded-lg p-4"
                    >
                      {/* Single row: Job info + Pipeline + Match Score */}
                      <div className="flex items-center justify-between gap-4">
                        {/* Left: Job info */}
                        <div className="min-w-0 flex-shrink">
                          <Link
                            href={`/dashboard/jobs/${app.job.id}`}
                            className="text-sm font-medium text-[#1F2937] hover:text-primary"
                          >
                            {app.job.title}
                          </Link>
                          <p className="text-xs text-[#6B7280]">
                            {app.job.department || "General"} • {app.job.location} • {sourceText} • {formatDate(app.createdAt)}
                          </p>
                        </div>

                        {/* Right: Pipeline + Match Score */}
                        <div className="flex items-center gap-4 flex-shrink-0">
                          {/* Pipeline Progress Bar or Rejected Badge */}
                          {isRejected ? (
                            <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide rounded-full bg-[#DC2626] text-white">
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
                                      status === "completed" && "bg-[#059669] text-white",
                                      status === "pending" && "bg-[#F3F4F6] text-[#9CA3AF]"
                                    )}>
                                      {stage.label}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Match Score */}
                          {app.matchScore && (
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-medium text-[#6B7280]">Match</span>
                              <div className="flex gap-0.5 w-[80px]">
                                {[1, 2, 3, 4, 5].map((block) => (
                                  <div
                                    key={block}
                                    className={clsx(
                                      "flex-1 h-2 rounded-sm",
                                      getBlockColor(block)
                                    )}
                                  />
                                ))}
                              </div>
                              <span className="text-xs font-semibold text-[#1F2937]">
                                {app.matchScore}/5
                              </span>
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
                <div className="bg-white border border-[#E5E7EB] rounded-lg p-8 text-center">
                  <p className="text-[#6B7280]">No interviews scheduled</p>
                </div>
              ) : (
                candidate.applications.flatMap((app) =>
                  app.interviews.map((interview) => (
                    <div
                      key={interview.id}
                      className="bg-white border border-[#E5E7EB] rounded-lg p-4"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <p className="text-sm font-medium text-[#1F2937]">
                            {interview.type.replace(/_/g, " ")}
                          </p>
                          <p className="text-xs text-[#6B7280]">
                            for {app.job.title}
                          </p>
                        </div>
                        <span
                          className={clsx(
                            "px-2.5 py-1 text-xs font-medium rounded-full",
                            interview.status === "COMPLETED" && "bg-[#D1FAE5] text-[#059669]",
                            interview.status === "SCHEDULED" && "bg-[#DBEAFE] text-[#2563EB]",
                            interview.status === "CANCELLED" && "bg-[#FEE2E2] text-[#DC2626]"
                          )}
                        >
                          {interview.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-[#6B7280]">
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
                <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 mb-4">
                  <textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Add a note..."
                    className="w-full h-24 p-3 border border-[#E5E7EB] rounded-lg text-sm placeholder:text-[#9CA3AF] focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none"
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
                      className="bg-white border border-[#E5E7EB] rounded-lg p-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center text-xs font-semibold">
                          {getInitials(note.user.fullName)}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <p className="text-sm font-medium text-[#1F2937]">
                              {note.user.fullName}
                            </p>
                            <span className="text-xs text-[#6B7280]">
                              {formatDate(note.createdAt)}
                            </span>
                          </div>
                          <p className="text-sm text-[#6B7280]">{note.content}</p>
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
        <div className="w-[340px] shrink-0 ml-auto p-6 border-l border-[#E5E7EB] bg-white">
          {/* Applicant Card */}
          <div className="mb-6 pb-6 border-b border-[#E5E7EB]">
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
                <h3 className="text-base font-semibold text-[#1F2937]">{candidate.fullName}</h3>
                <p className="text-xs text-[#6B7280]">
                  {candidate.source ? `Source: ${candidate.source}` : "Direct application"}
                </p>
              </div>
            </div>

            {/* Contact Info */}
            <div className="space-y-2 mb-4">
              <a
                href={`mailto:${candidate.email}`}
                className="flex items-center gap-2 text-sm text-[#3B82F6] hover:underline"
              >
                <Mail className="w-4 h-4" />
                {candidate.email}
              </a>
              {candidate.phone && (
                <a
                  href={`tel:${candidate.phone}`}
                  className="flex items-center gap-2 text-sm text-[#3B82F6] hover:underline"
                >
                  <Phone className="w-4 h-4" />
                  {candidate.phone}
                </a>
              )}
              {candidate.location && (
                <div className="flex items-center gap-2 text-sm text-[#6B7280]">
                  <MapPin className="w-4 h-4" />
                  {candidate.location}
                </div>
              )}
              {candidate.linkedinUrl && (
                <a
                  href={ensureAbsoluteUrl(candidate.linkedinUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-sm text-[#3B82F6] hover:underline"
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
                  className="flex items-center gap-2 text-sm text-[#3B82F6] hover:underline"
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
                <User className="w-4 h-4 text-[#6B7280]" />
                <span className="text-sm font-medium text-[#1F2937]">Details</span>
              </div>
              <ChevronDown
                className={clsx(
                  "w-4 h-4 text-[#6B7280] transition-transform",
                  expandedSections.applicationFields && "rotate-180"
                )}
              />
            </button>
            {expandedSections.applicationFields && (
              <div className="mt-2 space-y-3">
                {candidate.currentCompany && (
                  <div className="flex items-start gap-2">
                    <Briefcase className="w-4 h-4 text-[#9CA3AF] mt-0.5" />
                    <div>
                      <p className="text-xs text-[#6B7280]">Current Company</p>
                      <p className="text-sm text-[#1F2937]">{candidate.currentCompany}</p>
                    </div>
                  </div>
                )}
                {candidate.currentTitle && (
                  <div className="flex items-start gap-2">
                    <User className="w-4 h-4 text-[#9CA3AF] mt-0.5" />
                    <div>
                      <p className="text-xs text-[#6B7280]">Current Title</p>
                      <p className="text-sm text-[#1F2937]">{candidate.currentTitle}</p>
                    </div>
                  </div>
                )}
                {candidate.experienceYears !== null && (
                  <div className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-[#9CA3AF] mt-0.5" />
                    <div>
                      <p className="text-xs text-[#6B7280]">Experience</p>
                      <p className="text-sm text-[#1F2937]">{candidate.experienceYears} years</p>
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
                <Paperclip className="w-4 h-4 text-[#6B7280]" />
                <span className="text-sm font-medium text-[#1F2937]">Attachments</span>
                <span className="px-1.5 py-0.5 bg-[#F3F4F6] text-[#6B7280] text-xs rounded-full">
                  {candidate.attachments.length + (candidate.resumeUrl ? 1 : 0)}
                </span>
              </div>
              <ChevronDown
                className={clsx(
                  "w-4 h-4 text-[#6B7280] transition-transform",
                  expandedSections.attachments && "rotate-180"
                )}
              />
            </button>
            {expandedSections.attachments && (
              <div className="mt-2 space-y-2">
                {/* Show resume from resumeUrl if exists */}
                {candidate.resumeUrl && (
                  <a
                    href={candidate.resumeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 p-3 border border-[#E5E7EB] rounded-lg hover:bg-[#F9FAFB]"
                  >
                    <FileText className="w-5 h-5 text-[#EF4444]" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-[#1F2937] truncate">
                        {candidate.resumeFileName || "Resume"}
                      </p>
                      <p className="text-xs text-[#6B7280]">CV/Resume</p>
                    </div>
                    <Download className="w-4 h-4 text-[#6B7280]" />
                  </a>
                )}
                {/* Show other attachments with delete option */}
                {candidate.attachments.map((attachment) => (
                  <div
                    key={attachment.id}
                    className="flex items-center gap-3 p-3 border border-[#E5E7EB] rounded-lg hover:bg-[#F9FAFB] group"
                  >
                    <FileText className="w-5 h-5 text-[#EF4444]" />
                    <a
                      href={attachment.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-w-0"
                    >
                      <p className="text-sm text-[#1F2937] truncate">{attachment.fileName}</p>
                      <p className="text-xs text-[#6B7280]">{formatFileSize(attachment.fileSize)}</p>
                    </a>
                    <a
                      href={attachment.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 hover:bg-[#F3F4F6] rounded"
                    >
                      <Download className="w-4 h-4 text-[#6B7280]" />
                    </a>
                    <button
                      onClick={() => handleDeleteAttachment(attachment.id)}
                      className="p-1 hover:bg-[#FEE2E2] rounded opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Delete attachment"
                    >
                      <Trash2 className="w-4 h-4 text-[#EF4444]" />
                    </button>
                  </div>
                ))}
                {/* Show no attachments message if neither resume nor attachments exist */}
                {!candidate.resumeUrl && candidate.attachments.length === 0 && (
                  <p className="text-sm text-[#9CA3AF]">No attachments</p>
                )}
                {/* Upload button - only show if under 5 attachments */}
                {(candidate.attachments.length + (candidate.resumeUrl ? 1 : 0)) < 5 && (
                  <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-[#D1D5DB] rounded-lg cursor-pointer hover:border-primary hover:bg-[#F9FAFB] transition-colors">
                    <input
                      type="file"
                      className="hidden"
                      onChange={handleAttachmentUpload}
                      disabled={uploadingAttachment}
                    />
                    {uploadingAttachment ? (
                      <Loader2 className="w-4 h-4 text-[#6B7280] animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4 text-[#6B7280]" />
                    )}
                    <span className="text-sm text-[#6B7280]">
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
                <Tag className="w-4 h-4 text-[#6B7280]" />
                <span className="text-sm font-medium text-[#1F2937]">Tags</span>
              </div>
              <ChevronDown
                className={clsx(
                  "w-4 h-4 text-[#6B7280] transition-transform",
                  expandedSections.tags && "rotate-180"
                )}
              />
            </button>
            {expandedSections.tags && (
              <div className="mt-2">
                <div className="flex flex-wrap gap-2 mb-2">
                  {candidate.tags.length === 0 ? (
                    <p className="text-sm text-[#9CA3AF]">No tags</p>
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full border border-dashed border-[#D1D5DB] text-[#6B7280] hover:border-primary hover:text-primary transition-colors"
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
                      <div className="absolute left-0 bottom-full mb-1 w-48 bg-white border border-[#E5E7EB] rounded-lg shadow-lg z-20 py-1 max-h-48 overflow-y-auto">
                        {(() => {
                          const taggedIds = new Set(candidate.tags.map((t) => t.id));
                          const availableTags = allTags.filter(
                            (t) => !taggedIds.has(t.id)
                          );
                          if (availableTags.length === 0) {
                            return (
                              <p className="px-3 py-2 text-sm text-[#6B7280] text-center">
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
                              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[#1F2937] hover:bg-[#F9FAFB] disabled:opacity-50"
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
                <Users className="w-4 h-4 text-[#6B7280]" />
                <span className="text-sm font-medium text-[#1F2937]">Communities</span>
              </div>
              <ChevronDown
                className={clsx(
                  "w-4 h-4 text-[#6B7280] transition-transform",
                  expandedSections.communities && "rotate-180"
                )}
              />
            </button>
            {expandedSections.communities && (
              <div className="mt-2">
                <div className="flex flex-wrap gap-2 mb-2">
                  {candidate.communities.length === 0 ? (
                    <p className="text-sm text-[#9CA3AF]">Not in any community</p>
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
                          title="Remove from community"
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full border border-dashed border-[#D1D5DB] text-[#6B7280] hover:border-primary hover:text-primary transition-colors"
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
                      <div className="absolute left-0 bottom-full mb-1 w-48 bg-white border border-[#E5E7EB] rounded-lg shadow-lg z-20 py-1 max-h-48 overflow-y-auto">
                        {(() => {
                          const memberOfIds = new Set(candidate.communities.map((c) => c.id));
                          const availableCommunities = allCommunities.filter(
                            (c) => !memberOfIds.has(c.id)
                          );
                          if (availableCommunities.length === 0) {
                            return (
                              <p className="px-3 py-2 text-sm text-[#6B7280] text-center">
                                {allCommunities.length === 0
                                  ? "No communities yet"
                                  : "Already in all communities"}
                              </p>
                            );
                          }
                          return availableCommunities.map((community) => (
                            <button
                              key={community.id}
                              onClick={() => handleAddToCommunity(community.id)}
                              disabled={addingToCommunity === community.id}
                              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[#1F2937] hover:bg-[#F9FAFB] disabled:opacity-50"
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
    </div>
  );
}
