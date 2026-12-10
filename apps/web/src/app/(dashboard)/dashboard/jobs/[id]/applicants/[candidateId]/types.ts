import { safeHref } from "@/lib/safe-href";

// Shared types for the applicant detail page and its modal components

export interface Experience {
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

export interface Education {
  id: string;
  institution: string;
  degree: string | null;
  field: string | null;
  startDate: string | null;
  endDate: string | null;
  grade: string | null;
  achievements: string[];
}

export interface Certification {
  id: string;
  name: string;
  issuer: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  credentialId: string | null;
  credentialUrl: string | null;
}

export interface AddedByUser {
  id: string;
  fullName: string;
  role: string;
}

export interface Candidate {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  location: string | null;
  avatarUrl: string | null;
  resumeUrl: string | null;
  resumeFileName: string | null;
  resumeDocumentId: string | null;
  linkedinUrl: string | null;
  portfolioUrl: string | null;
  currentTitle: string | null;
  currentCompany: string | null;
  experienceYears: number | null;
  skills: string[];
  summary: string | null;
  experience: Experience[];
  education: Education[];
  certifications: Certification[];
  addedBy: AddedByUser | null;
}

export interface Job {
  id: string;
  title: string;
  description: string;
  department: string | null;
  location: string | null;
  employmentType: string;
  salaryMin: number | null;
  salaryMax: number | null;
  requirements: string[];
  status: string;
}

export interface Interview {
  id: string;
  type: string;
  status: string;
  scheduledAt: string;
  durationMinutes: number;
  meetingUrl: string | null;
  location: string | null;
  notes: string | null;
  feedback: string | null;
  rating: number | null;
  interviewer: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  } | null;
}

export interface Note {
  id: string;
  content: string;
  type: string;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  };
}

export interface Activity {
  id: string;
  type: string;
  description: string;
  timestamp: string;
  user?: string;
}

export interface LinkedApplication {
  id: string;
  jobId: string;
  jobTitle: string;
  department: string | null;
  location: string | null;
  jobStatus: string;
  applicationStatus: string;
  appliedAt: string;
}

export interface ApplicationAttachment {
  id: string;
  displayName: string;
  fileName: string;
  fileType: string | null;
  fileSize: number | null;
  fileUrl: string;
  storagePath: string | null;
  createdAt: string;
}

export interface EmailLog {
  id: string;
  subject: string;
  recipientEmail: string;
  senderEmail: string;
  templateType: string;
  hasAttachment: boolean;
  attachmentName: string | null;
  sentAt: string;
  sentBy: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  };
}

export interface CommunicationItem {
  id: string;
  type: "sent" | "received";
  subject: string;
  bodyPreview?: string;
  body?: string;
  recipientEmail?: string;
  senderEmail?: string;
  from?: string;
  fromName?: string;
  to?: string;
  templateType?: string;
  hasAttachment?: boolean;
  attachmentName?: string | null;
  hasAttachments?: boolean;
  sentAt: string;
  isFromCandidate: boolean;
  isRead?: boolean;
  hasReply?: boolean;
  sentFromApp?: boolean;
  conversationId?: string;
  /** Replies in the same Outlook conversation, oldest first */
  replies?: CommunicationItem[];
  /** The candidate wrote last */
  awaitingReply?: boolean;
  /** The thread is in this user's mailbox, so they can answer in it */
  canReplyInThread?: boolean;
  sentBy?: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  };
}

export interface Message {
  id: string;
  subject: string | null;
  content: string;
  channel: string;
  direction: string;
  status: string;
  createdAt: string;
  sender: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  };
}

export interface ApplicationData {
  id: string;
  status: string;
  source: string | null;
  appliedAt: string;
  createdAt: string;
  updatedAt: string;
  rejectedAt: string | null;
  rejectedAtStage: string | null;
  rejectedReason: string | null;
  rejectionEmailSentAt: string | null;
  withdrawnAt: string | null;
  withdrawnAtStage: string | null;
  withdrawnReason: string | null;
  coverLetter: string | null;
  isGuest: boolean;
  isRegistered?: boolean;
  job: Job;
  candidate: Candidate;
  interviews: Interview[];
  notes: Note[];
  activities: Activity[];
  linkedApplications: LinkedApplication[];
  attachments: ApplicationAttachment[];
  emailLogs: EmailLog[];
  messages: Message[];
}

// Helper functions used by multiple components

/** Same names as the pipeline board. `action` labels the button that moves someone into the stage. */
export const PIPELINE_STAGES = [
  { key: "NEW", label: "New", action: "Move to New" },
  { key: "SCREENING", label: "Screening", action: "Start screening" },
  { key: "INTERVIEW", label: "Interview", action: "Move to interview" },
  { key: "OFFER", label: "Offer", action: "Move to offer" },
  { key: "HIRED", label: "Hired", action: "Mark as hired" },
] as const;

export function getStageIndex(status: string) {
  const idx = PIPELINE_STAGES.findIndex((s) => s.key === status);
  return idx >= 0 ? idx : 0;
}

export function formatDate(dateString: string | null) {
  if (!dateString) return "Present";
  const date = new Date(dateString);
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

export function formatFullDate(dateString: string) {
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatFullDateTime(dateString: string) {
  const date = new Date(dateString);
  const datePart = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const timePart = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${datePart} at ${timePart}`;
}

export function calculateDuration(startDate: string | null, endDate: string | null, isCurrent: boolean) {
  if (!startDate) return "";
  const start = new Date(startDate);
  const end = isCurrent || !endDate ? new Date() : new Date(endDate);
  const months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  const years = Math.floor(months / 12);
  const remainingMonths = months % 12;

  if (years > 0 && remainingMonths > 0) {
    return `${years} year${years > 1 ? "s" : ""}, ${remainingMonths} month${remainingMonths > 1 ? "s" : ""}`;
  } else if (years > 0) {
    return `${years} year${years > 1 ? "s" : ""}`;
  } else {
    return `${remainingMonths} month${remainingMonths > 1 ? "s" : ""}`;
  }
}

export function getAttachmentUrl(attachment: ApplicationAttachment, mode: 'view' | 'download' = 'view'): string {
  if (attachment.storagePath) {
    const baseUrl = `/api/files/${encodeURIComponent(attachment.storagePath)}`;
    return mode === 'download' ? `${baseUrl}?download=true` : `${baseUrl}?view=true`;
  }
  return safeHref(attachment.fileUrl);
}

// Helper to get a working resume download URL.
// OneDrive URLs contain short-lived access tokens that expire.
// Route those through our API which fetches a fresh token on demand.
export function getResumeDownloadUrl(candidate: Candidate): string {
  if (candidate.resumeDocumentId) {
    return `/api/files/${encodeURIComponent(candidate.resumeDocumentId)}?download=true`;
  }
  if (candidate.resumeUrl?.startsWith("/api/files/")) return `${candidate.resumeUrl.split("?")[0]}?download=true`;
  return safeHref(candidate.resumeUrl);
}
