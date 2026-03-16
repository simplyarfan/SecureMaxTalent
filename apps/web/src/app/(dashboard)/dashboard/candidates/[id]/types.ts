export interface Community {
  id: string;
  name: string;
  color: string;
}

export interface Application {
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

export interface CandidateData {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  location: string | null;
  resumeUrl: string | null;
  resumeFileName: string | null;
  resumeStoragePath: string | null;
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
    storagePath: string | null;
  }[];
  assessments: {
    id: string;
    overallScore: number | null;
    completedAt: string;
    assessment: { name: string };
  }[];
  timeline?: TimelineEvent[];
}

export interface CandidateResponse {
  success: boolean;
  data: CandidateData;
  error?: string;
}

export interface CommunitiesResponse {
  success: boolean;
  data: Community[];
}

export interface TagsResponse {
  success: boolean;
  data: { id: string; name: string; color: string }[];
}

export interface TimelineEvent {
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

export interface TimelineResponse {
  success: boolean;
  data: TimelineEvent[];
  error?: string;
}

// Pipeline stages
export const stages = [
  { key: "NEW", label: "NEW", step: 1 },
  { key: "SCREENING", label: "SCREENING", step: 2 },
  { key: "INTERVIEW", label: "INTERVIEW", step: 3 },
  { key: "OFFER", label: "OFFER", step: 4 },
  { key: "HIRED", label: "HIRED", step: 5 },
];

// Tabs configuration
export const candidateTabs = [
  { key: "overview", label: "Overview" },
  { key: "timeline", label: "Timeline" },
  { key: "applications", label: "Applications" },
  { key: "interviews", label: "Interviews" },
  { key: "notes", label: "Notes" },
];

// Helper to ensure URLs have proper protocol for external links
export const ensureAbsoluteUrl = (url: string | null): string => {
  if (!url) return "";
  const trimmed = url.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return `https://${trimmed}`;
};

// Helper to detect if a URL is a GitHub link
export const isGitHubUrl = (url: string | null): boolean => {
  if (!url) return false;
  return url.toLowerCase().includes("github.com");
};

// Helper to get a working file download URL.
// OneDrive download URLs contain short-lived access tokens that expire.
// Route those through our API which fetches a fresh token on demand.
export const getFileDownloadUrl = (
  fileUrl: string,
  storagePath?: string | null
): string => {
  if (!fileUrl) return "#";

  // If the URL is from OneDrive/SharePoint (has expiring tokens), route through our API
  const isOneDriveUrl =
    fileUrl.includes("sharepoint.com") || fileUrl.includes("1drv.ms");

  if (storagePath && isOneDriveUrl) {
    return `/api/files/${encodeURIComponent(storagePath)}?download=true`;
  }

  // Permanent URLs (Vercel Blob, etc.) can be used directly
  return fileUrl;
};
