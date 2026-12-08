"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import {
  ArrowLeft,
  Briefcase,
  MapPin,
  Building2,
  Clock,
  DollarSign,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Globe,
  Users,
  ChevronRight,
  Shield,
  Send,
  FileText,
  Star,
  Zap,
  X,
  Upload,
  Paperclip,
  Check,
  FileSearch,
  AlertTriangle,
  User,
  Link2 as LinkIcon,
  GraduationCap,
  Plus,
} from "lucide-react";
import { clsx } from "clsx";
import { PortalLayout } from "@/components/PortalLayout";

interface Job {
  id: string;
  title: string;
  department: string;
  location: string;
  employmentType: string;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  description?: string;
  requirements?: string[];
  requiredSkills?: string[];
  preferredSkills?: string[];
  benefits?: string[];
  status: string;
  createdAt: string;
  company: {
    id: string;
    name: string;
    logoUrl?: string;
    website?: string;
    industry?: string;
  };
}

interface UserData {
  id: string;
  email: string;
  fullName: string;
}

interface CandidateProfile {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  currentTitle?: string;
  currentCompany?: string;
  resumeUrl?: string;
  resumeFileName?: string;
  attachments?: Array<{
    id: string;
    fileName: string;
    fileType: string;
    fileUrl?: string;
  }>;
}

interface Application {
  id: string;
  status: string;
  createdAt: string;
  job: {
    id: string;
    title: string;
  };
}

interface JobDetailClientProps {
  initialAppliedJobIds: string[];
}

const formatEmploymentType = (type: string) => {
  const types: Record<string, string> = {
    FULL_TIME: "Full-time",
    PART_TIME: "Part-time",
    CONTRACT: "Contract",
    INTERNSHIP: "Internship",
    REMOTE: "Remote",
  };
  return types[type] || type;
};

const formatSalary = (min?: number, max?: number, currency?: string) => {
  if (!min && !max) return null;
  const curr = currency || "SAR";
  const formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: curr,
    maximumFractionDigits: 0,
  });
  if (min && max) {
    return `${formatter.format(min)} - ${formatter.format(max)}`;
  }
  if (min) return `From ${formatter.format(min)}`;
  if (max) return `Up to ${formatter.format(max)}`;
  return null;
};

const getTimeAgo = (date: string) => {
  const now = new Date();
  const posted = new Date(date);
  const diffDays = Math.floor((now.getTime() - posted.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) {
    const w = Math.floor(diffDays / 7);
    return `${w} ${w === 1 ? "week" : "weeks"} ago`;
  }
  const m = Math.floor(diffDays / 30);
  return `${m} ${m === 1 ? "month" : "months"} ago`;
};

// ============================================================================
// CV DATA CLEANING - Simple normalization (new ATS parser handles cleaning)
// ============================================================================

// Interface for parsed CV data
interface ParsedCVDataForCleaning {
  fullName?: string;
  email?: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  currentTitle?: string;
  currentCompany?: string;
  summary?: string;
  skills?: string[];
  experienceYears?: number;
  experience?: Array<{
    title: string;
    company: string;
    location?: string;
    startDate?: string;
    endDate?: string;
    isCurrent?: boolean;
    description?: string;
  }>;
  education?: Array<{
    institution: string;
    degree?: string;
    field?: string;
    startDate?: string;
    endDate?: string;
    grade?: string;
  }>;
}

// Simple string normalization
const normalizeString = (str: string | undefined | null): string | undefined => {
  if (!str) return undefined;
  const cleaned = str.trim().replace(/\s+/g, ' ');
  return cleaned.length > 0 ? cleaned : undefined;
};

// Simple cleaning function - new ATS parser already handles garbage detection
const cleanParsedCVData = (data: ParsedCVDataForCleaning): ParsedCVDataForCleaning => {
  return {
    fullName: normalizeString(data.fullName),
    email: data.email?.trim().toLowerCase(),
    phone: normalizeString(data.phone),
    location: normalizeString(data.location),
    linkedinUrl: normalizeString(data.linkedinUrl),
    portfolioUrl: normalizeString(data.portfolioUrl),
    currentTitle: normalizeString(data.currentTitle),
    currentCompany: normalizeString(data.currentCompany),
    summary: normalizeString(data.summary),
    experienceYears: data.experienceYears,
    skills: data.skills?.filter(s => s && s.trim().length > 0),
    experience: data.experience?.map(exp => ({
      title: normalizeString(exp.title) || '',
      company: normalizeString(exp.company) || '',
      location: normalizeString(exp.location),
      startDate: normalizeString(exp.startDate),
      endDate: exp.isCurrent ? 'Present' : normalizeString(exp.endDate),
      isCurrent: exp.isCurrent,
      description: normalizeString(exp.description),
    })).filter(exp => exp.title || exp.company || exp.description),
    education: data.education?.map(edu => ({
      institution: normalizeString(edu.institution) || '',
      degree: normalizeString(edu.degree),
      field: normalizeString(edu.field),
      startDate: normalizeString(edu.startDate),
      endDate: normalizeString(edu.endDate),
      grade: normalizeString(edu.grade),
    })).filter(edu => edu.institution || edu.degree || edu.field),
  };
};

// Stage indicator component for progress display
type SubmissionStageType = 'idle' | 'validating' | 'uploading' | 'analyzing' | 'submitting' | 'complete' | 'error';

function StageIndicator({
  stage,
  currentStage,
  label,
  icon,
}: {
  stage: SubmissionStageType;
  currentStage: SubmissionStageType;
  label: string;
  icon: React.ReactNode;
}) {
  const stageOrder: SubmissionStageType[] = ['validating', 'uploading', 'analyzing', 'submitting', 'complete'];
  const currentIndex = stageOrder.indexOf(currentStage);
  const stageIndex = stageOrder.indexOf(stage);

  const isComplete = currentIndex > stageIndex;
  const isCurrent = currentStage === stage;
  const isPending = currentIndex < stageIndex;

  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className={clsx(
          "w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300",
          isComplete && "bg-green-500 text-white",
          isCurrent && "bg-primary text-white animate-pulse",
          isPending && "bg-slate-200 text-slate-400"
        )}
      >
        {isComplete ? (
          <Check className="w-4 h-4" />
        ) : isCurrent ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          icon
        )}
      </div>
      <span
        className={clsx(
          "text-xs font-medium transition-colors",
          isComplete && "text-green-600",
          isCurrent && "text-primary",
          isPending && "text-slate-400"
        )}
      >
        {label}
      </span>
    </div>
  );
}

export default function JobDetailClient({ initialAppliedJobIds }: JobDetailClientProps) {
  const params = useParams();
  const router = useRouter();
  const jobId = params.id as string;

  const { data, isLoading, error } = useSWR<{ success: boolean; data: Job; error?: string }>(
    `/api/careers/jobs/${jobId}`,
    { revalidateOnFocus: false, dedupingInterval: 30000 }
  );

  const { data: userData, error: userError } = useSWR<{ success: boolean; data: UserData & { applications?: Application[] } }>(
    "/api/portal/auth/me",
    { revalidateOnFocus: false }
  );

  useEffect(() => {
    if (userError) {
      router.push("/portal/login");
    }
  }, [userError, router]);

  const job = data?.data;

  // Fetch user's CandidateAccount profile (not company-specific Candidate)
  const { data: profileData, isLoading: profileLoading } = useSWR<{ success: boolean; data: CandidateProfile | null }>(
    "/api/portal/my-profile",
    { revalidateOnFocus: false, dedupingInterval: 30000 }
  );

  // User has a complete profile if they have name, email, and preferably a resume
  const hasProfile = profileData?.success && profileData?.data &&
    profileData.data.fullName && profileData.data.email;

  // Check if user has already applied - use server-provided data initially, then client data when available
  const hasApplied = userData?.data?.applications?.some(app => app.job.id === jobId)
    ?? initialAppliedJobIds.includes(jobId);
  const existingApplication = userData?.data?.applications?.find(app => app.job.id === jobId);

  const [showApplyModal, setShowApplyModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [applyError, setApplyError] = useState("");
  const [applySuccess, setApplySuccess] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");

  // Progress stages for submission
  type SubmissionStage = 'idle' | 'validating' | 'uploading' | 'analyzing' | 'submitting' | 'complete' | 'error';
  const [submissionStage, setSubmissionStage] = useState<SubmissionStage>('idle');
  const [invalidCVError, setInvalidCVError] = useState<{ message: string; detectedType?: string } | null>(null);

  // CV parsing status (for immediate parsing on file selection)
  type CVParseStatus = 'idle' | 'parsing' | 'parsed' | 'error';
  const [cvParseStatus, setCvParseStatus] = useState<CVParseStatus>('idle');
  const [cvParseError, setCvParseError] = useState<string | null>(null);

  // CV selection: 'profile' uses existing profile CV, 'custom' uploads new one
  const [cvSource, setCvSource] = useState<'profile' | 'custom'>('profile');
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [cvFileName, setCvFileName] = useState<string>("");

  // Additional attachments (up to 4)
  const [attachments, setAttachments] = useState<File[]>([]);

  // Parsed CV data for review and editing
  interface ParsedCVDataState {
    fullName?: string;
    email?: string;
    phone?: string;
    location?: string;
    linkedinUrl?: string;
    portfolioUrl?: string;
    currentTitle?: string;
    currentCompany?: string;
    summary?: string;
    skills?: string[];
    experienceYears?: number;
    experience?: Array<{
      title: string;
      company: string;
      location?: string;
      startDate?: string;
      endDate?: string;
      isCurrent?: boolean;
      description?: string;
    }>;
    education?: Array<{
      institution: string;
      degree?: string;
      field?: string;
      startDate?: string;
      endDate?: string;
      grade?: string;
    }>;
  }
  const [parsedCVData, setParsedCVData] = useState<ParsedCVDataState | null>(null);
  const [editedCVData, setEditedCVData] = useState<ParsedCVDataState | null>(null);

  const handleApplyClick = () => {
    if (!hasProfile) {
      // Redirect to My Profile page to complete profile before applying
      const returnUrl = encodeURIComponent(`/portal/jobs/${jobId}`);
      router.push(`/portal/my-profile?returnUrl=${returnUrl}`);
      return;
    }
    // Reset modal state
    setParsedCVData(null);
    setEditedCVData(null);
    setCvParseStatus('idle');
    setCvParseError(null);
    setApplyError("");
    setShowApplyModal(true);
  };

  const handleCloseModal = () => {
    setShowApplyModal(false);
    setParsedCVData(null);
    setEditedCVData(null);
    setCvFile(null);
    setCvFileName("");
    setCoverLetter("");
    setCvSource('profile');
    setAttachments([]);
    setCvParseStatus('idle');
    setCvParseError(null);
    setApplyError("");
    setInvalidCVError(null);
    setSubmissionStage('idle');
  };

  const handleSubmitApplication = async () => {
    if (!job || !profileData?.data) return;
    setIsSubmitting(true);
    setApplyError("");
    setInvalidCVError(null);
    setSubmissionStage('idle');

    // Validate CV requirement
    const hasProfileResume = !!profileData.data.resumeFileName;
    if (cvSource === 'profile' && !hasProfileResume) {
      setApplyError("Please upload a CV or add one to your profile first");
      setIsSubmitting(false);
      return;
    }
    if (cvSource === 'custom' && !cvFile) {
      setApplyError("Please upload a CV for this application");
      setIsSubmitting(false);
      return;
    }

    try {
      // Stage 1: Validating (if custom CV)
      if (cvSource === 'custom' && cvFile) {
        setSubmissionStage('validating');
        await new Promise(resolve => setTimeout(resolve, 300)); // Brief pause for visual feedback
      }

      const formData = new FormData();
      formData.append("jobId", jobId);
      formData.append("source", "CAREERS_PAGE");
      if (coverLetter) formData.append("coverLetter", coverLetter);

      // CV handling based on selection
      formData.append("cvSource", cvSource);
      if (cvSource === 'custom' && cvFile) {
        formData.append("cv", cvFile);

        // Include the user-reviewed/edited parsed data
        if (editedCVData) {
          formData.append("parsedData", JSON.stringify(editedCVData));
        }
      }

      // Add attachments (up to 4)
      attachments.forEach((file) => {
        formData.append("attachments", file);
      });

      // Stage 2: Uploading
      if (cvSource === 'custom' && cvFile) {
        setSubmissionStage('uploading');
      } else {
        setSubmissionStage('submitting');
      }

      const response = await fetch("/api/careers/apply", {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      const result = await response.json();

      // Check for invalid CV error
      if (!response.ok) {
        if (result.code === 'INVALID_CV') {
          setSubmissionStage('error');
          setInvalidCVError({
            message: result.error || "This document doesn't appear to be a CV/resume.",
            detectedType: result.detectedType,
          });
          setIsSubmitting(false);
          return;
        }
        throw new Error(result.error || "Failed to submit application");
      }

      // Stage 3: Analyzing (if we got here with custom CV, it means upload succeeded)
      if (cvSource === 'custom' && cvFile) {
        setSubmissionStage('analyzing');
        await new Promise(resolve => setTimeout(resolve, 500)); // Brief pause for visual feedback
      }

      // Stage 4: Complete
      setSubmissionStage('complete');
      await new Promise(resolve => setTimeout(resolve, 300)); // Brief pause before closing

      setApplySuccess(true);
      handleCloseModal();
    } catch (err) {
      setSubmissionStage('error');
      setApplyError(err instanceof Error ? err.message : "Failed to submit application");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        setApplyError("CV file size exceeds 10MB limit");
        return;
      }
      const allowedTypes = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
      if (!allowedTypes.includes(file.type)) {
        setApplyError("CV must be a PDF, DOC, or DOCX file");
        return;
      }

      // Set file immediately for UI display
      setCvFile(file);
      setCvFileName(file.name);
      setCvSource('custom');
      setApplyError("");
      setCvParseError(null);
      setCvParseStatus('parsing');

      // Parse CV in background to extract data
      try {
        const formData = new FormData();
        formData.append("file", file);

        const response = await fetch("/api/portal/cv/parse", {
          method: "POST",
          credentials: "include",
          body: formData,
        });

        const result = await response.json();

        if (!response.ok) {
          setCvParseStatus('error');
          setCvParseError(result.error || "Failed to parse CV.");
          setParsedCVData(null);
          setEditedCVData(null);
        } else {
          setCvParseStatus('parsed');
          setCvParseError(null);
          // Store parsed data for inline editing (cleaned)
          if (result.data) {
            const cleanedData = cleanParsedCVData(result.data);
            setParsedCVData(cleanedData);
            setEditedCVData(cleanedData);
          } else {
            setParsedCVData(null);
            setEditedCVData(null);
          }
        }
      } catch {
        // If parsing fails, still allow submission (server will parse again)
        setCvParseStatus('parsed');
        setParsedCVData(null);
        setEditedCVData(null);
        console.error("CV parse request failed, allowing submission");
      }
    }
  };

  // Attachment handlers
  const allowedAttachmentTypes = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "image/jpeg",
    "image/png",
    "image/gif",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ];

  const handleAttachmentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const newFiles = Array.from(files);
    const remainingSlots = 4 - attachments.length;

    if (newFiles.length > remainingSlots) {
      setApplyError(`You can only add ${remainingSlots} more attachment${remainingSlots !== 1 ? 's' : ''}`);
      return;
    }

    for (const file of newFiles) {
      if (file.size > 10 * 1024 * 1024) {
        setApplyError(`File "${file.name}" exceeds 10MB limit`);
        return;
      }
      if (!allowedAttachmentTypes.includes(file.type)) {
        setApplyError(`File "${file.name}" is not a supported format`);
        return;
      }
    }

    setAttachments([...attachments, ...newFiles]);
    setApplyError("");
    // Reset input
    e.target.value = "";
  };

  const removeAttachment = (index: number) => {
    setAttachments(attachments.filter((_, i) => i !== index));
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith("image/")) return "🖼️";
    if (fileType.includes("pdf")) return "📄";
    if (fileType.includes("word") || fileType.includes("document")) return "📝";
    if (fileType.includes("excel") || fileType.includes("spreadsheet")) return "📊";
    return "📎";
  };

  if (isLoading) {
    return (
      <PortalLayout>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Back Button Skeleton */}
          <div className="h-5 w-24 bg-slate-200 rounded mb-6 animate-pulse" />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Main Content Skeleton */}
            <div className="lg:col-span-2 space-y-6">
              {/* Job Header Skeleton */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6">
                <div className="flex items-start gap-4 mb-6">
                  <div className="w-16 h-16 rounded-xl bg-slate-200 animate-pulse flex-shrink-0" />
                  <div className="flex-1">
                    <div className="h-7 w-64 bg-slate-200 rounded animate-pulse" />
                    <div className="h-5 w-40 bg-slate-200 rounded mt-2 animate-pulse" />
                    <div className="flex flex-wrap gap-2 mt-4">
                      <div className="h-8 w-28 bg-slate-200 rounded-md animate-pulse" />
                      <div className="h-8 w-24 bg-slate-200 rounded-md animate-pulse" />
                      <div className="h-8 w-32 bg-slate-200 rounded-md animate-pulse" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Description Skeleton */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6">
                <div className="h-6 w-32 bg-slate-200 rounded mb-4 animate-pulse" />
                <div className="space-y-3">
                  <div className="h-4 w-full bg-slate-200 rounded animate-pulse" />
                  <div className="h-4 w-full bg-slate-200 rounded animate-pulse" />
                  <div className="h-4 w-3/4 bg-slate-200 rounded animate-pulse" />
                  <div className="h-4 w-full bg-slate-200 rounded animate-pulse" />
                  <div className="h-4 w-5/6 bg-slate-200 rounded animate-pulse" />
                </div>
              </div>

              {/* Requirements Skeleton */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6">
                <div className="h-6 w-28 bg-slate-200 rounded mb-4 animate-pulse" />
                <div className="space-y-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="flex items-center gap-2">
                      <div className="w-4 h-4 bg-slate-200 rounded-full animate-pulse" />
                      <div className="h-4 w-48 bg-slate-200 rounded animate-pulse" />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Sidebar Skeleton */}
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-6 sticky top-24">
                <div className="h-12 w-full bg-slate-200 rounded-lg mb-4 animate-pulse" />
                <div className="space-y-3">
                  <div className="h-4 w-full bg-slate-200 rounded animate-pulse" />
                  <div className="h-4 w-3/4 bg-slate-200 rounded animate-pulse" />
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-6">
                <div className="h-5 w-36 bg-slate-200 rounded mb-4 animate-pulse" />
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 rounded-lg bg-slate-200 animate-pulse" />
                  <div>
                    <div className="h-5 w-32 bg-slate-200 rounded animate-pulse" />
                    <div className="h-4 w-24 bg-slate-200 rounded mt-1 animate-pulse" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </PortalLayout>
    );
  }

  if (error || !job) {
    return (
      <PortalLayout>
        <div className="min-h-[60vh] flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-8 max-w-md w-full text-center">
            <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-8 h-8 text-red-500" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mb-2">Job Not Found</h1>
            <p className="text-slate-600 mb-6">{data?.error || "This position may no longer be available."}</p>
            <Link href="/portal/jobs" className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors">
              <ArrowLeft className="w-4 h-4" />Browse All Jobs
            </Link>
          </div>
        </div>
      </PortalLayout>
    );
  }

  if (job.status === "PAUSED") {
    return (
      <PortalLayout>
        <div className="min-h-[60vh] flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-8 max-w-lg w-full text-center">
            <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-6"><Clock className="w-8 h-8 text-amber-600" /></div>
            <h1 className="text-2xl font-bold text-slate-900 mb-3">Not Accepting Applications</h1>
            <p className="text-slate-600 mb-2"><span className="font-semibold">{job.title}</span> at {job.company.name}</p>
            <p className="text-slate-500 text-sm mb-8">This position is temporarily paused.</p>
            <Link href="/portal/jobs" className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors"><ArrowLeft className="w-4 h-4" />Browse Other Jobs</Link>
          </div>
        </div>
      </PortalLayout>
    );
  }

  if (job.status === "ARCHIVED") {
    return (
      <PortalLayout>
        <div className="min-h-[60vh] flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-8 max-w-lg w-full text-center">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-6"><AlertCircle className="w-8 h-8 text-slate-500" /></div>
            <h1 className="text-2xl font-bold text-slate-900 mb-3">Position Closed</h1>
            <p className="text-slate-600 mb-2"><span className="font-semibold">{job.title}</span> at {job.company.name}</p>
            <p className="text-slate-500 text-sm mb-8">This role is no longer available.</p>
            <Link href="/portal/jobs" className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors"><ArrowLeft className="w-4 h-4" />Browse Open Jobs</Link>
          </div>
        </div>
      </PortalLayout>
    );
  }

  if (applySuccess) {
    return (
      <PortalLayout>
        <div className="min-h-[60vh] flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-8 max-w-lg w-full text-center">
            <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-6"><CheckCircle2 className="w-10 h-10 text-green-600" /></div>
            <h1 className="text-2xl font-bold text-slate-900 mb-3">Application Submitted!</h1>
            <p className="text-slate-600 mb-2">Thank you for applying to <span className="font-semibold">{job.title}</span></p>
            <p className="text-slate-500 text-sm mb-8">at {job.company.name}. We&apos;ll review your application and get back to you soon.</p>
            <div className="bg-slate-50 rounded-lg p-4 mb-8"><p className="text-sm text-slate-600">Track your application status in your candidate portal.</p></div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Link href="/portal" className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors">View My Applications</Link>
              <Link href="/portal/jobs" className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors">Browse More Jobs</Link>
            </div>
          </div>
        </div>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <nav className="flex items-center gap-2 text-sm text-slate-500 mb-6">
          <Link href="/portal/jobs" className="hover:text-primary transition-colors flex items-center gap-1"><ArrowLeft className="w-4 h-4" />Browse Jobs</Link>
          <ChevronRight className="w-4 h-4" />
          <span className="text-slate-900 font-medium truncate">{job.title}</span>
        </nav>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 mb-8">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-16 h-16 rounded-xl bg-slate-100 flex items-center justify-center flex-shrink-0">
                {job.company.logoUrl ? <img src={job.company.logoUrl} alt={job.company.name} className="w-14 h-14 rounded-lg object-contain" /> : <Building2 className="w-8 h-8 text-slate-400" />}
              </div>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-1">{job.title}</h1>
                <p className="text-lg text-slate-600 mb-3">{job.company.name}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {job.location && <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-700 text-sm rounded-md"><MapPin className="w-3.5 h-3.5" />{job.location}</span>}
                  {job.employmentType && <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary/5 text-primary text-sm font-medium rounded-md"><Briefcase className="w-3.5 h-3.5" />{formatEmploymentType(job.employmentType)}</span>}
                  {job.department && <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-700 text-sm rounded-md">{job.department}</span>}
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-slate-500 text-sm"><Clock className="w-3.5 h-3.5" />{getTimeAgo(job.createdAt)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            {formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency) && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-green-50 rounded-lg flex items-center justify-center"><DollarSign className="w-6 h-6 text-green-600" /></div>
                  <div><p className="text-sm text-slate-500">Salary Range</p><p className="text-xl font-bold text-slate-900">{formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)}</p></div>
                </div>
              </div>
            )}
            {job.description && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><FileText className="w-5 h-5 text-primary" />About the Role</h2>
                <div className="prose prose-slate max-w-none"><p className="text-slate-600 leading-relaxed whitespace-pre-line">{job.description}</p></div>
              </div>
            )}
            {job.requirements && job.requirements.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><Shield className="w-5 h-5 text-primary" />Requirements</h2>
                <ul className="space-y-3">{job.requirements.map((req, idx) => <li key={idx} className="flex items-start gap-3"><div className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5"><CheckCircle2 className="w-3 h-3 text-primary" /></div><span className="text-slate-600">{req}</span></li>)}</ul>
              </div>
            )}
            {job.requiredSkills && job.requiredSkills.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><Zap className="w-5 h-5 text-primary" />Required Skills</h2>
                <div className="flex flex-wrap gap-2">{job.requiredSkills.map((skill, idx) => <span key={idx} className="px-4 py-2 bg-primary/5 text-primary text-sm font-medium rounded-lg border border-primary/10">{skill}</span>)}</div>
              </div>
            )}
            {job.preferredSkills && job.preferredSkills.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><Star className="w-5 h-5 text-amber-500" />Nice to Have</h2>
                <div className="flex flex-wrap gap-2">{job.preferredSkills.map((skill, idx) => <span key={idx} className="px-4 py-2 bg-slate-100 text-slate-700 text-sm font-medium rounded-lg">{skill}</span>)}</div>
              </div>
            )}
            {job.benefits && job.benefits.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-green-500" />Benefits & Perks</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{job.benefits.map((benefit, idx) => <div key={idx} className="flex items-center gap-3 p-3 bg-green-50 rounded-lg"><CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" /><span className="text-slate-700">{benefit}</span></div>)}</div>
              </div>
            )}
          </div>
          <div className="lg:col-span-1">
            <div className="sticky top-24 space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-6">
                <h3 className="text-lg font-bold text-slate-900 mb-4">{hasApplied ? "Application Status" : "Interested in this role?"}</h3>
                {hasApplied ? (
                  <>
                    <Link href="/portal" className="w-full py-3.5 font-semibold rounded-lg transition-all flex items-center justify-center gap-2 bg-green-100 text-green-700 hover:bg-green-200">
                      <CheckCircle2 className="w-5 h-5" />Already Applied
                    </Link>
                    <p className="mt-4 text-sm text-slate-500 text-center">View your application in the dashboard</p>
                  </>
                ) : (
                  <>
                    <button onClick={handleApplyClick} disabled={profileLoading} className={clsx("w-full py-3.5 font-semibold rounded-lg transition-all flex items-center justify-center gap-2", profileLoading ? "bg-slate-100 text-slate-400 cursor-not-allowed" : "bg-primary text-white hover:bg-primary-hover")}>
                      {profileLoading ? <><Loader2 className="w-5 h-5 animate-spin" />Loading...</> : hasProfile ? <><Send className="w-5 h-5" />Apply Now</> : <><Users className="w-5 h-5" />Create Profile & Apply</>}
                    </button>
                    {!hasProfile && !profileLoading && <p className="mt-4 text-sm text-slate-500 text-center">Complete your profile to apply</p>}
                  </>
                )}
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-6">
                <h3 className="text-lg font-bold text-slate-900 mb-4">About {job.company.name}</h3>
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center">{job.company.logoUrl ? <img src={job.company.logoUrl} alt={job.company.name} className="w-10 h-10 rounded-lg object-contain" /> : <Building2 className="w-6 h-6 text-slate-400" />}</div>
                  <div><p className="font-semibold text-slate-900">{job.company.name}</p>{job.company.industry && <p className="text-sm text-slate-500">{job.company.industry}</p>}</div>
                </div>
                {job.company.website && <a href={job.company.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"><Globe className="w-4 h-4" />Visit Website</a>}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 p-4 z-50">
          {hasApplied ? (
            <Link href="/portal" className="w-full py-3.5 font-semibold rounded-lg transition-all flex items-center justify-center gap-2 bg-green-100 text-green-700 hover:bg-green-200">
              <CheckCircle2 className="w-5 h-5" />Already Applied
            </Link>
          ) : (
            <button onClick={handleApplyClick} disabled={profileLoading} className={clsx("w-full py-3.5 font-semibold rounded-lg transition-all flex items-center justify-center gap-2", profileLoading ? "bg-slate-100 text-slate-400 cursor-not-allowed" : "bg-primary text-white hover:bg-primary-hover")}>
              {profileLoading ? <><Loader2 className="w-5 h-5 animate-spin" />Loading...</> : hasProfile ? <><Send className="w-5 h-5" />Apply Now</> : <><Users className="w-5 h-5" />Create Profile & Apply</>}
            </button>
          )}
        </div>
      </div>

      {showApplyModal && profileData?.data && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-slate-100">
              <div className="flex items-center justify-between mb-3">
                <div><h2 className="text-xl font-bold text-slate-900">Apply for {job.title}</h2><p className="text-sm text-slate-500 mt-1">at {job.company.name}</p></div>
                <button onClick={handleCloseModal} className="p-2 hover:bg-slate-100 rounded-lg transition-colors"><X className="w-5 h-5 text-slate-400" /></button>
              </div>
            </div>
            <div className="p-6 space-y-6">
              {/* Upload Section - always shown */}
              <>
              <div className="bg-slate-50 rounded-lg p-4">
                <p className="text-xs text-slate-500 uppercase tracking-wide mb-2">Applying as</p>
                <p className="font-semibold text-slate-900">{profileData.data.fullName}</p>
                <p className="text-sm text-slate-600">{profileData.data.email}</p>
                {profileData.data.currentTitle && <p className="text-sm text-slate-500 mt-1">{profileData.data.currentTitle}{profileData.data.currentCompany && ` at ${profileData.data.currentCompany}`}</p>}
              </div>
              {/* CV Selection Section */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-3">CV / Resume <span className="text-primary font-normal">*</span></label>

                {/* Option 1: Use Profile CV (only show if they have one) */}
                {profileData.data.resumeFileName && (
                  <label
                    className={clsx(
                      "flex items-center gap-3 p-4 rounded-lg border-2 cursor-pointer transition-all mb-3",
                      cvSource === 'profile'
                        ? "border-primary bg-primary/5"
                        : "border-slate-200 hover:border-slate-300"
                    )}
                  >
                    <div className={clsx(
                      "w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0",
                      cvSource === 'profile' ? "border-primary bg-primary" : "border-slate-300"
                    )}>
                      {cvSource === 'profile' && <Check className="w-3 h-3 text-white" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-slate-900">Use my profile CV</p>
                      <div className="flex items-center gap-2 mt-1">
                        <FileText className="w-4 h-4 text-slate-400 flex-shrink-0" />
                        <p className="text-sm text-slate-600 truncate">{profileData.data.resumeFileName}</p>
                      </div>
                    </div>
                    <input
                      type="radio"
                      name="cvSource"
                      checked={cvSource === 'profile'}
                      onChange={() => setCvSource('profile')}
                      className="sr-only"
                    />
                  </label>
                )}

                {/* Option 2: Upload custom CV for this application */}
                <label
                  className={clsx(
                    "flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-all",
                    cvSource === 'custom'
                      ? "border-primary bg-primary/5"
                      : "border-slate-200 hover:border-slate-300"
                  )}
                >
                  <div className={clsx(
                    "w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 mt-0.5",
                    cvSource === 'custom' ? "border-primary bg-primary" : "border-slate-300"
                  )}>
                    {cvSource === 'custom' && <Check className="w-3 h-3 text-white" />}
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-slate-900">
                      {profileData.data.resumeFileName ? "Upload a tailored CV for this job" : "Upload your CV"}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Submit a CV customized for this specific role
                    </p>

                    {/* File upload area - only show when custom is selected */}
                    {cvSource === 'custom' && (
                      <div className="mt-3">
                        {cvFile ? (
                          <div className={clsx(
                            "rounded-lg border overflow-hidden",
                            cvParseStatus === 'error' ? "border-red-300 bg-red-50" :
                            cvParseStatus === 'parsed' ? "border-green-300 bg-green-50" :
                            "border-slate-200 bg-white"
                          )}>
                            {/* File info row */}
                            <div className="flex items-center gap-3 p-3">
                              {cvParseStatus === 'parsing' ? (
                                <Loader2 className="w-5 h-5 text-primary flex-shrink-0 animate-spin" />
                              ) : cvParseStatus === 'parsed' ? (
                                <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
                              ) : cvParseStatus === 'error' ? (
                                <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0" />
                              ) : (
                                <FileText className="w-5 h-5 text-primary flex-shrink-0" />
                              )}
                              <div className="flex-1 min-w-0 overflow-hidden">
                                <p className="text-sm font-medium text-slate-900 truncate max-w-[200px]" title={cvFileName}>
                                  {cvFileName}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {cvParseStatus === 'parsing' ? "Extracting information..." :
                                   cvParseStatus === 'parsed' ? "Parsed successfully • " + (cvFile.size / 1024 / 1024).toFixed(2) + " MB" :
                                   cvParseStatus === 'error' ? "Parse failed" :
                                   (cvFile.size / 1024 / 1024).toFixed(2) + " MB"}
                                </p>
                              </div>
                              {cvParseStatus !== 'parsing' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setCvFile(null);
                                    setCvFileName("");
                                    setCvParseStatus('idle');
                                    setCvParseError(null);
                                    setParsedCVData(null);
                                    setEditedCVData(null);
                                  }}
                                  className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors flex-shrink-0"
                                >
                                  <X className="w-4 h-4 text-slate-400" />
                                </button>
                              )}
                            </div>

                            {/* Parsing progress bar */}
                            {cvParseStatus === 'parsing' && (
                              <div className="h-1 bg-slate-200">
                                <div className="h-full bg-primary animate-pulse" style={{ width: '60%' }} />
                              </div>
                            )}

                            {/* Parse error message */}
                            {cvParseStatus === 'error' && cvParseError && (
                              <div className="px-3 pb-3 pt-1">
                                <p className="text-xs text-red-600 mb-2">{cvParseError}</p>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setCvFile(null);
                                    setCvFileName("");
                                    setCvParseStatus('idle');
                                    setCvParseError(null);
                                    setParsedCVData(null);
                                    setEditedCVData(null);
                                    setTimeout(() => document.getElementById("cv-upload")?.click(), 100);
                                  }}
                                  className="w-full py-2 bg-primary text-white text-xs font-medium rounded-md hover:bg-primary-hover transition-colors flex items-center justify-center gap-1"
                                >
                                  <Upload className="w-3 h-3" />
                                  Choose Different File
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div
                            className="border-2 border-dashed border-slate-200 rounded-lg p-4 text-center hover:border-slate-300 hover:bg-slate-50 transition-colors"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              document.getElementById("cv-upload")?.click();
                            }}
                          >
                            <Upload className="w-6 h-6 text-slate-400 mx-auto mb-1" />
                            <p className="text-sm text-slate-600">Click to upload CV</p>
                            <p className="text-xs text-slate-400 mt-1">PDF, DOC, DOCX (Max 10MB)</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <input
                    type="radio"
                    name="cvSource"
                    checked={cvSource === 'custom'}
                    onChange={() => setCvSource('custom')}
                    className="sr-only"
                  />
                </label>
                <input
                  id="cv-upload"
                  type="file"
                  accept=".pdf,.doc,.docx"
                  onChange={handleCvFileChange}
                  className="hidden"
                />

                <p className="text-xs text-slate-500 mt-2 flex items-center gap-1">
                  <Zap className="w-3 h-3" />
                  We&apos;ll extract your experience and skills from your CV
                </p>
              </div>

              {/* Parsed CV Fields - show inline when CV is parsed */}
              {cvSource === 'custom' && cvParseStatus === 'parsed' && editedCVData && (
                <div className="space-y-5 bg-slate-50 rounded-xl p-5 border border-slate-200">
                  {/* Success Header */}
                  <div className="flex items-center gap-2 text-green-700 bg-green-50 px-3 py-2 rounded-lg border border-green-200">
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                    <span className="text-sm font-medium">CV parsed successfully - review and edit if needed</span>
                  </div>

                  {/* Basic Info Section */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                      <User className="w-4 h-4" /> Basic Information
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Full Name</label>
                        <input
                          type="text"
                          value={editedCVData.fullName || ''}
                          onChange={(e) => setEditedCVData(prev => prev ? {...prev, fullName: e.target.value} : prev)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                          placeholder="Your full name"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Email</label>
                        <input
                          type="email"
                          value={editedCVData.email || ''}
                          onChange={(e) => setEditedCVData(prev => prev ? {...prev, email: e.target.value} : prev)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                          placeholder="your@email.com"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Phone</label>
                        <input
                          type="text"
                          value={editedCVData.phone || ''}
                          onChange={(e) => setEditedCVData(prev => prev ? {...prev, phone: e.target.value} : prev)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                          placeholder="+1 (555) 000-0000"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Location</label>
                        <input
                          type="text"
                          value={editedCVData.location || ''}
                          onChange={(e) => setEditedCVData(prev => prev ? {...prev, location: e.target.value} : prev)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                          placeholder="City, Country"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Current Title</label>
                        <input
                          type="text"
                          value={editedCVData.currentTitle || ''}
                          onChange={(e) => setEditedCVData(prev => prev ? {...prev, currentTitle: e.target.value} : prev)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                          placeholder="Software Engineer"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Current Company</label>
                        <input
                          type="text"
                          value={editedCVData.currentCompany || ''}
                          onChange={(e) => setEditedCVData(prev => prev ? {...prev, currentCompany: e.target.value} : prev)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                          placeholder="Company Name"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Links Section */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                      <LinkIcon className="w-4 h-4" /> Links
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">LinkedIn</label>
                        <input
                          type="url"
                          value={editedCVData.linkedinUrl || ''}
                          onChange={(e) => setEditedCVData(prev => prev ? {...prev, linkedinUrl: e.target.value} : prev)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                          placeholder="linkedin.com/in/yourprofile"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Portfolio/Website</label>
                        <input
                          type="url"
                          value={editedCVData.portfolioUrl || ''}
                          onChange={(e) => setEditedCVData(prev => prev ? {...prev, portfolioUrl: e.target.value} : prev)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                          placeholder="yourportfolio.com"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Skills Section */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                        <Zap className="w-4 h-4" /> Skills
                        <span className="text-xs font-normal text-slate-400">({editedCVData.skills?.length || 0})</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          const skill = prompt('Enter a skill:');
                          if (skill?.trim()) {
                            setEditedCVData(prev => prev ? {
                              ...prev,
                              skills: [...(prev.skills || []), skill.trim()]
                            } : prev);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-primary hover:text-primary-hover hover:bg-primary/5 rounded transition-colors"
                      >
                        <Plus className="w-3 h-3" /> Add Skill
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {editedCVData.skills && editedCVData.skills.length > 0 ? (
                        editedCVData.skills.map((skill, idx) => (
                          <span key={idx} className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 text-slate-700 text-sm rounded-full">
                            {skill}
                            <button type="button" onClick={() => setEditedCVData(prev => prev ? {...prev, skills: prev.skills?.filter((_, i) => i !== idx)} : prev)} className="ml-1 hover:text-red-500">
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))
                      ) : (
                        <p className="text-sm text-slate-400 italic">No skills extracted</p>
                      )}
                    </div>
                  </div>

                  {/* Work Experience Section - Editable */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                        <Briefcase className="w-4 h-4" /> Work Experience
                        <span className="text-xs font-normal text-slate-400">({editedCVData.experience?.length || 0})</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setEditedCVData(prev => prev ? {
                            ...prev,
                            experience: [...(prev.experience || []), { title: '', company: '', location: '', startDate: '', endDate: '', isCurrent: false }]
                          } : prev);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-primary hover:text-primary-hover hover:bg-primary/5 rounded transition-colors"
                      >
                        <Plus className="w-3 h-3" /> Add Experience
                      </button>
                    </div>
                    {editedCVData.experience && editedCVData.experience.length > 0 ? (
                      <div className="space-y-3">
                        {editedCVData.experience.map((exp, idx) => (
                          <div key={idx} className="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 grid grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={exp.title || ''}
                                  onChange={(e) => setEditedCVData(prev => {
                                    if (!prev?.experience) return prev;
                                    const newExp = [...prev.experience];
                                    newExp[idx] = {...newExp[idx], title: e.target.value};
                                    return {...prev, experience: newExp};
                                  })}
                                  className="px-2 py-1.5 text-sm font-medium border border-slate-200 rounded focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                                  placeholder="Job Title"
                                />
                                <input
                                  type="text"
                                  value={exp.company || ''}
                                  onChange={(e) => setEditedCVData(prev => {
                                    if (!prev?.experience) return prev;
                                    const newExp = [...prev.experience];
                                    newExp[idx] = {...newExp[idx], company: e.target.value};
                                    return {...prev, experience: newExp};
                                  })}
                                  className="px-2 py-1.5 text-sm border border-slate-200 rounded focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                                  placeholder="Company"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => setEditedCVData(prev => prev ? {...prev, experience: prev.experience?.filter((_, i) => i !== idx)} : prev)}
                                className="p-1 hover:bg-red-50 hover:text-red-500 rounded transition-colors"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <input
                                type="text"
                                value={exp.startDate || ''}
                                onChange={(e) => setEditedCVData(prev => {
                                  if (!prev?.experience) return prev;
                                  const newExp = [...prev.experience];
                                  newExp[idx] = {...newExp[idx], startDate: e.target.value};
                                  return {...prev, experience: newExp};
                                })}
                                className="px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                                placeholder="Start Date"
                              />
                              <input
                                type="text"
                                value={exp.isCurrent ? 'Present' : (exp.endDate || '')}
                                onChange={(e) => setEditedCVData(prev => {
                                  if (!prev?.experience) return prev;
                                  const newExp = [...prev.experience];
                                  const val = e.target.value;
                                  newExp[idx] = {...newExp[idx], endDate: val === 'Present' ? '' : val, isCurrent: val.toLowerCase() === 'present'};
                                  return {...prev, experience: newExp};
                                })}
                                className="px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                                placeholder="End Date"
                              />
                              <input
                                type="text"
                                value={exp.location || ''}
                                onChange={(e) => setEditedCVData(prev => {
                                  if (!prev?.experience) return prev;
                                  const newExp = [...prev.experience];
                                  newExp[idx] = {...newExp[idx], location: e.target.value};
                                  return {...prev, experience: newExp};
                                })}
                                className="px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                                placeholder="Location"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-400 italic">No work experience extracted</p>
                    )}
                  </div>

                  {/* Education Section - Editable */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                        <GraduationCap className="w-4 h-4" /> Education
                        <span className="text-xs font-normal text-slate-400">({editedCVData.education?.length || 0})</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setEditedCVData(prev => prev ? {
                            ...prev,
                            education: [...(prev.education || []), { institution: '', degree: '', field: '', grade: '' }]
                          } : prev);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-primary hover:text-primary-hover hover:bg-primary/5 rounded transition-colors"
                      >
                        <Plus className="w-3 h-3" /> Add Education
                      </button>
                    </div>
                    {editedCVData.education && editedCVData.education.length > 0 ? (
                      <div className="space-y-3">
                        {editedCVData.education.map((edu, idx) => (
                          <div key={idx} className="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 grid grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={edu.degree || ''}
                                  onChange={(e) => setEditedCVData(prev => {
                                    if (!prev?.education) return prev;
                                    const newEdu = [...prev.education];
                                    newEdu[idx] = {...newEdu[idx], degree: e.target.value};
                                    return {...prev, education: newEdu};
                                  })}
                                  className="px-2 py-1.5 text-sm font-medium border border-slate-200 rounded focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                                  placeholder="Degree"
                                />
                                <input
                                  type="text"
                                  value={edu.institution || ''}
                                  onChange={(e) => setEditedCVData(prev => {
                                    if (!prev?.education) return prev;
                                    const newEdu = [...prev.education];
                                    newEdu[idx] = {...newEdu[idx], institution: e.target.value};
                                    return {...prev, education: newEdu};
                                  })}
                                  className="px-2 py-1.5 text-sm border border-slate-200 rounded focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                                  placeholder="Institution"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => setEditedCVData(prev => prev ? {...prev, education: prev.education?.filter((_, i) => i !== idx)} : prev)}
                                className="p-1 hover:bg-red-50 hover:text-red-500 rounded transition-colors"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={edu.field || ''}
                                onChange={(e) => setEditedCVData(prev => {
                                  if (!prev?.education) return prev;
                                  const newEdu = [...prev.education];
                                  newEdu[idx] = {...newEdu[idx], field: e.target.value};
                                  return {...prev, education: newEdu};
                                })}
                                className="px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                                placeholder="Field of Study"
                              />
                              <input
                                type="text"
                                value={edu.grade || ''}
                                onChange={(e) => setEditedCVData(prev => {
                                  if (!prev?.education) return prev;
                                  const newEdu = [...prev.education];
                                  newEdu[idx] = {...newEdu[idx], grade: e.target.value};
                                  return {...prev, education: newEdu};
                                })}
                                className="px-2 py-1.5 text-xs border border-slate-200 rounded focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
                                placeholder="Grade/GPA"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-400 italic">No education extracted</p>
                    )}
                  </div>
                </div>
              )}

              {/* Additional Attachments Section */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Additional Attachments <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <p className="text-xs text-slate-500 mb-3">
                  Add portfolio, certificates, recommendation letters, or other relevant documents (up to 4 files)
                </p>

                {/* Uploaded attachments list */}
                {attachments.length > 0 && (
                  <div className="space-y-2 mb-3">
                    {attachments.map((file, index) => (
                      <div key={index} className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                        <span className="text-lg flex-shrink-0">{getFileIcon(file.type)}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{file.name}</p>
                          <p className="text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeAttachment(index)}
                          className="p-1.5 hover:bg-slate-200 rounded-lg transition-colors"
                        >
                          <X className="w-4 h-4 text-slate-400" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add attachment button */}
                {attachments.length < 4 && (
                  <div
                    className="border-2 border-dashed border-slate-200 rounded-lg p-4 text-center cursor-pointer hover:border-slate-300 hover:bg-slate-50 transition-colors"
                    onClick={() => document.getElementById("attachment-upload")?.click()}
                  >
                    <Paperclip className="w-6 h-6 text-slate-400 mx-auto mb-1" />
                    <p className="text-sm text-slate-600">
                      {attachments.length === 0 ? "Add attachments" : "Add more"}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      PDF, DOC, DOCX, Images, Excel (Max 10MB each) · {4 - attachments.length} remaining
                    </p>
                  </div>
                )}
                <input
                  id="attachment-upload"
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif,.xls,.xlsx"
                  onChange={handleAttachmentChange}
                  className="hidden"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Cover Letter <span className="text-slate-400 font-normal">(Optional)</span></label>
                <textarea value={coverLetter} onChange={(e) => setCoverLetter(e.target.value)} rows={5} placeholder="Tell us why you're interested in this role..." className="w-full px-4 py-3 rounded-lg border border-slate-200 text-sm focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none resize-none transition-all" />
              </div>
              </>
            </div>
            {/* Footer with progress stages or invalid CV error */}
            <div className="p-6 border-t border-slate-100">
              {/* Invalid CV Error Display */}
              {invalidCVError && (
                <div className="mb-4">
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="font-medium text-amber-800">Invalid Document</p>
                        <p className="text-sm text-amber-700 mt-1">{invalidCVError.message}</p>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setInvalidCVError(null);
                      setSubmissionStage('idle');
                      setCvFile(null);
                      setCvFileName("");
                      // Trigger file picker
                      setTimeout(() => document.getElementById("cv-upload")?.click(), 100);
                    }}
                    className="w-full mt-3 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors flex items-center justify-center gap-2"
                  >
                    <Upload className="w-5 h-5" />
                    Choose Different File
                  </button>
                </div>
              )}

              {/* Progress Stages Display */}
              {isSubmitting && submissionStage !== 'idle' && !invalidCVError && (
                <div className="mb-4">
                  <div className="bg-slate-50 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-4">
                      {/* Stage indicators */}
                      {cvSource === 'custom' ? (
                        // Full stages for custom CV upload
                        <>
                          <StageIndicator
                            stage="validating"
                            currentStage={submissionStage}
                            label="Validating"
                            icon={<FileSearch className="w-4 h-4" />}
                          />
                          <div className="flex-1 h-0.5 bg-slate-200 mx-2">
                            <div className={clsx(
                              "h-full bg-primary transition-all duration-300",
                              ['uploading', 'analyzing', 'submitting', 'complete'].includes(submissionStage) ? "w-full" : "w-0"
                            )} />
                          </div>
                          <StageIndicator
                            stage="uploading"
                            currentStage={submissionStage}
                            label="Uploading"
                            icon={<Upload className="w-4 h-4" />}
                          />
                          <div className="flex-1 h-0.5 bg-slate-200 mx-2">
                            <div className={clsx(
                              "h-full bg-primary transition-all duration-300",
                              ['analyzing', 'submitting', 'complete'].includes(submissionStage) ? "w-full" : "w-0"
                            )} />
                          </div>
                          <StageIndicator
                            stage="analyzing"
                            currentStage={submissionStage}
                            label="Analyzing"
                            icon={<Zap className="w-4 h-4" />}
                          />
                          <div className="flex-1 h-0.5 bg-slate-200 mx-2">
                            <div className={clsx(
                              "h-full bg-primary transition-all duration-300",
                              ['submitting', 'complete'].includes(submissionStage) ? "w-full" : "w-0"
                            )} />
                          </div>
                          <StageIndicator
                            stage="submitting"
                            currentStage={submissionStage}
                            label="Submitting"
                            icon={<Send className="w-4 h-4" />}
                          />
                        </>
                      ) : (
                        // Simple stage for profile CV
                        <div className="flex-1 flex items-center justify-center gap-3">
                          <Loader2 className="w-5 h-5 animate-spin text-primary" />
                          <span className="text-sm font-medium text-slate-700">Submitting your application...</span>
                        </div>
                      )}
                    </div>
                    {cvSource === 'custom' && (
                      <p className="text-xs text-slate-500 text-center">
                        {submissionStage === 'validating' && "Checking if document is a valid CV..."}
                        {submissionStage === 'uploading' && "Uploading your CV securely..."}
                        {submissionStage === 'analyzing' && "Extracting your experience and skills..."}
                        {submissionStage === 'submitting' && "Finalizing your application..."}
                        {submissionStage === 'complete' && "Application submitted successfully!"}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* General error message - shown near Submit button */}
              {applyError && !invalidCVError && (
                <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600 flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  {applyError}
                </div>
              )}

              {/* Action buttons - hide when showing invalid CV error */}
              {!invalidCVError && (
                <div className="flex gap-3">
                  {/* Cancel button */}
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    disabled={isSubmitting}
                    className="flex-1 py-3 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  {/* Submit button */}
                  <button
                    onClick={handleSubmitApplication}
                    disabled={isSubmitting || (cvSource === 'custom' && (cvParseStatus === 'parsing' || !cvFile))}
                    className="flex-1 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        {submissionStage === 'idle' ? "Preparing..." : "Processing..."}
                      </>
                    ) : cvParseStatus === 'parsing' ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Parsing CV...
                      </>
                    ) : (
                      <>
                        <Send className="w-5 h-5" />
                        Submit Application
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </PortalLayout>
  );
}
