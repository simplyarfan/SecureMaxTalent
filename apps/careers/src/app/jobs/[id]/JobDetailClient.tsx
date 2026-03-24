"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import {
  ArrowLeft,
  Briefcase,
  MapPin,
  Clock,
  DollarSign,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Globe,
  Users,
  Share2,
  ChevronRight,
  Shield,
  Send,
  FileText,
  Star,
  Zap,
  X,
  UserPlus,
  Upload,
  Check,
  Link as LinkIcon,
} from "lucide-react";
import { clsx } from "clsx";
import { GuestApplicationForm } from "@/components/GuestApplicationForm";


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
  resumeFileName?: string;
  attachments?: Array<{
    id: string;
    fileName: string;
    fileType: string;
    fileUrl: string;
  }>;
}

export interface JobDetailClientProps {
  initialJob: Job | null;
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
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  return `${Math.floor(diffDays / 30)} months ago`;
};

// Shared header component
function PageHeader({ isLoggedIn }: { isLoggedIn: boolean }) {
  return (
    <header className="bg-white border-b border-slate-100 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center">
            <img
              src="/SM_Logo.png"
              alt="SecureMax"
              className="h-10 w-auto"
            />
          </Link>

          <div className="flex items-center gap-3">
            {isLoggedIn ? (
              <Link
                href="/portal"
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
              >
                <Users className="w-4 h-4" />
                My Portal
              </Link>
            ) : (
              <Link
                href="/portal/login"
                className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export default function JobDetailClient({ initialJob }: JobDetailClientProps) {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const jobId = params.id as string;

  const urlSource = searchParams.get("source");
  const [applicationSource, setApplicationSource] = useState<string>("CAREERS_PAGE");

  useEffect(() => {
    if (urlSource) {
      const sourceMap: Record<string, string> = {
        linkedin: "LINKEDIN",
        indeed: "INDEED",
        glassdoor: "GLASSDOOR",
        referral: "REFERRAL",
        careers_page: "CAREERS_PAGE",
      };
      setApplicationSource(sourceMap[urlSource.toLowerCase()] || urlSource.toUpperCase());
    }
  }, [urlSource]);

  // Use SWR with fallbackData so initial render is instant (no loading spinner)
  const { data, error } = useSWR<{ success: boolean; data: Job; error?: string }>(
    `/api/careers/jobs/${jobId}`,
    {
      fallbackData: initialJob ? { success: true, data: initialJob } : undefined,
    }
  );

  const { data: userData, isLoading: userLoading } = useSWR<{ success: boolean; data: UserData }>(
    "/api/portal/auth/me",
    { revalidateOnFocus: false }
  );

  const job = data?.data;
  const isLoggedIn = userData?.success && userData?.data;

  const { data: profileData, isLoading: profileLoading } = useSWR<{ success: boolean; data: CandidateProfile | null }>(
    isLoggedIn ? "/api/portal/my-profile" : null
  );

  const hasProfile = profileData?.success && profileData?.data;

  const [showApplyModal, setShowApplyModal] = useState(false);
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [applyError, setApplyError] = useState("");
  const [applySuccess, setApplySuccess] = useState(false);
  const [guestSuccess, setGuestSuccess] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [linkCopied, setLinkCopied] = useState(false);
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [cvFileName, setCvFileName] = useState<string>("");

  const handleApplyClick = () => {
    const sourceParam = urlSource ? `?source=${urlSource}` : "";
    const jobPageUrl = `/jobs/${jobId}${sourceParam}`;

    if (!isLoggedIn) {
      const returnUrl = encodeURIComponent(jobPageUrl);
      router.push(`/portal/login?returnUrl=${returnUrl}`);
      return;
    }

    if (!hasProfile) {
      const returnUrl = encodeURIComponent(jobPageUrl);
      router.push(`/portal/my-profile?returnUrl=${returnUrl}`);
      return;
    }

    setShowApplyModal(true);
  };

  const handleSubmitApplication = async () => {
    if (!job || !profileData?.data) return;

    setIsSubmitting(true);
    setApplyError("");

    try {
      // Build FormData for the request (matching new API format)
      const formData = new FormData();
      formData.append("jobId", jobId);
      formData.append("source", applicationSource);

      if (coverLetter) {
        formData.append("coverLetter", coverLetter);
      }

      // Attach CV file if uploaded
      if (cvFile) {
        formData.append("cv", cvFile);
      }

      const response = await fetch("/api/careers/apply", {
        method: "POST",
        credentials: "include",
        body: formData, // Send FormData, not JSON
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to submit application");
      }

      setApplySuccess(true);
      setShowApplyModal(false);
      // Reset form state
      setCvFile(null);
      setCvFileName("");
      setCoverLetter("");
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : "Failed to submit application");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle CV file selection
  const handleCvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file size (10MB limit)
      if (file.size > 10 * 1024 * 1024) {
        setApplyError("CV file size exceeds 10MB limit");
        return;
      }
      // Validate file type
      const allowedTypes = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ];
      if (!allowedTypes.includes(file.type)) {
        setApplyError("CV must be a PDF, DOC, or DOCX file");
        return;
      }
      setCvFile(file);
      setCvFileName(file.name);
      setApplyError("");
    }
  };

  // Loading state - only shown if server didn't provide initial data
  if (!job && !error) {
    return (
      <div className="min-h-screen bg-white">
        <PageHeader isLoggedIn={false} />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)]">
          <div className="text-center">
            <Loader2 className="w-10 h-10 animate-spin text-primary mx-auto mb-4" />
            <p className="text-slate-600">Loading job details...</p>
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error || !job) {
    return (
      <div className="min-h-screen bg-white">
        <PageHeader isLoggedIn={false} />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)] px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-md w-full text-center">
            <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-8 h-8 text-red-500" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mb-2">Job Not Found</h1>
            <p className="text-slate-600 mb-6">
              {data?.error || "This position may no longer be available."}
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Browse All Jobs
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Paused state
  if (job.status === "PAUSED") {
    return (
      <div className="min-h-screen bg-white">
        <PageHeader isLoggedIn={!!isLoggedIn} />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)] px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-lg w-full text-center">
            <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <Clock className="w-8 h-8 text-amber-600" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mb-3">
              Not Accepting Applications
            </h1>
            <p className="text-slate-600 mb-2">
              <span className="font-semibold">{job.title}</span> at {job.company.name}
            </p>
            <p className="text-slate-500 text-sm mb-8">
              This position is temporarily paused. Check back later.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Browse Other Jobs
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Archived state
  if (job.status === "ARCHIVED") {
    return (
      <div className="min-h-screen bg-white">
        <PageHeader isLoggedIn={!!isLoggedIn} />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)] px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-lg w-full text-center">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <AlertCircle className="w-8 h-8 text-slate-500" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mb-3">Position Closed</h1>
            <p className="text-slate-600 mb-2">
              <span className="font-semibold">{job.title}</span> at {job.company.name}
            </p>
            <p className="text-slate-500 text-sm mb-8">
              This role is no longer available. Explore other opportunities below.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Browse Open Jobs
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Success state (logged in user)
  if (applySuccess) {
    return (
      <div className="min-h-screen bg-white">
        <PageHeader isLoggedIn={!!isLoggedIn} />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)] px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-lg w-full text-center">
            <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 className="w-10 h-10 text-green-600" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mb-3">Application Submitted!</h1>
            <p className="text-slate-600 mb-2">
              Thank you for applying to <span className="font-semibold">{job.title}</span>
            </p>
            <p className="text-slate-500 text-sm mb-8">
              at {job.company.name}. We&apos;ll review your application and get back to you soon.
            </p>

            <div className="bg-slate-50 rounded-lg p-4 mb-8">
              <p className="text-sm text-slate-600">
                Track your application status in your candidate portal.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                href="/portal"
                className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors"
              >
                View My Applications
              </Link>
              <Link
                href="/"
                className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors"
              >
                Browse More Jobs
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Success state (guest application) with animation
  if (guestSuccess) {
    return (
      <div className="min-h-screen bg-white">
        <PageHeader isLoggedIn={false} />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)] px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-lg w-full text-center animate-fadeIn">
            {/* Animated Success Checkmark */}
            <div className="relative w-24 h-24 mx-auto mb-6">
              {/* Outer ring animation */}
              <div className="absolute inset-0 rounded-full bg-green-100 animate-ping opacity-30" />
              {/* Inner circle */}
              <div className="absolute inset-0 rounded-full bg-green-50 flex items-center justify-center animate-scaleIn">
                {/* Checkmark with draw animation */}
                <svg
                  className="w-12 h-12 text-green-600"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path
                    d="M5 12l5 5L20 7"
                    className="animate-drawCheck"
                    style={{
                      strokeDasharray: 30,
                      strokeDashoffset: 30,
                      animation: 'drawCheck 0.5s ease-out 0.3s forwards',
                    }}
                  />
                </svg>
              </div>
              {/* Confetti particles */}
              <div className="absolute -top-2 left-1/2 w-2 h-2 bg-green-400 rounded-full animate-confetti1" />
              <div className="absolute -top-1 left-1/4 w-2 h-2 bg-primary rounded-full animate-confetti2" />
              <div className="absolute -top-1 right-1/4 w-2 h-2 bg-amber-400 rounded-full animate-confetti3" />
              <div className="absolute top-0 left-1/3 w-1.5 h-1.5 bg-blue-400 rounded-full animate-confetti4" />
              <div className="absolute top-0 right-1/3 w-1.5 h-1.5 bg-pink-400 rounded-full animate-confetti5" />
            </div>

            <h1 className="text-2xl font-bold text-slate-900 mb-3 animate-slideUp" style={{ animationDelay: '0.2s' }}>
              Application Submitted!
            </h1>
            <p className="text-slate-600 mb-2 animate-slideUp" style={{ animationDelay: '0.3s' }}>
              Thank you for applying to <span className="font-semibold">{job.title}</span>
            </p>
            <p className="text-slate-500 text-sm mb-6 animate-slideUp" style={{ animationDelay: '0.4s' }}>
              at {job.company.name}. We&apos;ll review your application and get back to you soon.
            </p>

            <div className="bg-primary/5 border border-primary/10 rounded-lg p-4 mb-8 animate-slideUp" style={{ animationDelay: '0.5s' }}>
              <div className="flex items-center gap-3 mb-2">
                <UserPlus className="w-5 h-5 text-primary" />
                <p className="text-sm font-medium text-slate-900">
                  Want to track your application?
                </p>
              </div>
              <p className="text-sm text-slate-600 mb-4">
                Create a free account to view your application status and apply to more jobs with one click.
              </p>
              <Link
                href={`/portal/register?returnUrl=${encodeURIComponent(`/jobs/${jobId}`)}`}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary-hover transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                Create Account
              </Link>
            </div>

            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors animate-slideUp"
              style={{ animationDelay: '0.6s' }}
            >
              Browse More Jobs
            </Link>
          </div>
        </div>

        {/* Animation keyframes */}
        <style jsx>{`
          @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }
          @keyframes scaleIn {
            from { transform: scale(0); opacity: 0; }
            to { transform: scale(1); opacity: 1; }
          }
          @keyframes drawCheck {
            to { stroke-dashoffset: 0; }
          }
          @keyframes slideUp {
            from { opacity: 0; transform: translateY(20px); }
            to { opacity: 1; transform: translateY(0); }
          }
          @keyframes confetti1 {
            0% { transform: translate(-50%, 0) scale(1); opacity: 1; }
            100% { transform: translate(-80px, -60px) scale(0); opacity: 0; }
          }
          @keyframes confetti2 {
            0% { transform: translate(-50%, 0) scale(1); opacity: 1; }
            100% { transform: translate(-50px, -80px) scale(0); opacity: 0; }
          }
          @keyframes confetti3 {
            0% { transform: translate(-50%, 0) scale(1); opacity: 1; }
            100% { transform: translate(50px, -70px) scale(0); opacity: 0; }
          }
          @keyframes confetti4 {
            0% { transform: translate(-50%, 0) scale(1); opacity: 1; }
            100% { transform: translate(-30px, -90px) scale(0); opacity: 0; }
          }
          @keyframes confetti5 {
            0% { transform: translate(-50%, 0) scale(1); opacity: 1; }
            100% { transform: translate(30px, -85px) scale(0); opacity: 0; }
          }
          .animate-fadeIn {
            animation: fadeIn 0.5s ease-out;
          }
          .animate-scaleIn {
            animation: scaleIn 0.4s ease-out;
          }
          .animate-slideUp {
            opacity: 0;
            animation: slideUp 0.5s ease-out forwards;
          }
          .animate-confetti1 {
            animation: confetti1 0.8s ease-out 0.3s forwards;
          }
          .animate-confetti2 {
            animation: confetti2 0.8s ease-out 0.4s forwards;
          }
          .animate-confetti3 {
            animation: confetti3 0.8s ease-out 0.35s forwards;
          }
          .animate-confetti4 {
            animation: confetti4 0.8s ease-out 0.45s forwards;
          }
          .animate-confetti5 {
            animation: confetti5 0.8s ease-out 0.5s forwards;
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <PageHeader isLoggedIn={!!isLoggedIn} />

      {/* Job Header Banner */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-2 text-sm text-slate-500 mb-6">
            <Link href="/" className="hover:text-primary transition-colors flex items-center gap-1">
              <ArrowLeft className="w-4 h-4" />
              All Jobs
            </Link>
            <ChevronRight className="w-4 h-4" />
            <span className="text-slate-900 font-medium truncate">{job.title}</span>
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-16 h-16 rounded-xl bg-slate-50 flex items-center justify-center flex-shrink-0">
                <img
                  src="/Logomark.svg"
                  alt={job.company.name}
                  className="w-10 h-10"
                />
              </div>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-1">
                  {job.title}
                </h1>
                <p className="text-lg text-slate-600 mb-3">{job.company.name}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {job.location && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-700 text-sm rounded-md">
                      <MapPin className="w-3.5 h-3.5" />
                      {job.location}
                    </span>
                  )}
                  {job.employmentType && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary/5 text-primary text-sm font-medium rounded-md">
                      <Briefcase className="w-3.5 h-3.5" />
                      {formatEmploymentType(job.employmentType)}
                    </span>
                  )}
                  {job.department && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-700 text-sm rounded-md">
                      {job.department}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-slate-500 text-sm">
                    <Clock className="w-3.5 h-3.5" />
                    {getTimeAgo(job.createdAt)}
                  </span>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Job Details */}
          <div className="lg:col-span-2 space-y-6">
            {/* Quick Stats */}
            {formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency) && (
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-green-50 rounded-lg flex items-center justify-center">
                    <DollarSign className="w-6 h-6 text-green-600" />
                  </div>
                  <div>
                    <p className="text-sm text-slate-500">Salary Range</p>
                    <p className="text-xl font-bold text-slate-900">
                      {formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Job Description */}
            {job.description && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" />
                  About the Role
                </h2>
                <div className="prose prose-slate max-w-none">
                  <p className="text-slate-600 leading-relaxed whitespace-pre-line">
                    {job.description}
                  </p>
                </div>
              </div>
            )}

            {/* Requirements */}
            {job.requirements && job.requirements.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <Shield className="w-5 h-5 text-primary" />
                  Requirements
                </h2>
                <ul className="space-y-3">
                  {job.requirements.map((req, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <div className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <CheckCircle2 className="w-3 h-3 text-primary" />
                      </div>
                      <span className="text-slate-600">{req}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Required Skills */}
            {job.requiredSkills && job.requiredSkills.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <Zap className="w-5 h-5 text-primary" />
                  Required Skills
                </h2>
                <div className="flex flex-wrap gap-2">
                  {job.requiredSkills.map((skill, idx) => (
                    <span
                      key={idx}
                      className="px-4 py-2 bg-primary/5 text-primary text-sm font-medium rounded-lg border border-primary/10"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Preferred Skills */}
            {job.preferredSkills && job.preferredSkills.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <Star className="w-5 h-5 text-amber-500" />
                  Nice to Have
                </h2>
                <div className="flex flex-wrap gap-2">
                  {job.preferredSkills.map((skill, idx) => (
                    <span
                      key={idx}
                      className="px-4 py-2 bg-slate-100 text-slate-700 text-sm font-medium rounded-lg"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Benefits */}
            {job.benefits && job.benefits.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-green-500" />
                  Benefits & Perks
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {job.benefits.map((benefit, idx) => (
                    <div key={idx} className="flex items-center gap-3 p-3 bg-green-50 rounded-lg">
                      <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
                      <span className="text-slate-700">{benefit}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column - Sidebar */}
          <div className="lg:col-span-1">
            {/* Apply Card - Sticky */}
            <div className="sticky top-24 space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h3 className="text-lg font-bold text-slate-900 mb-4">
                Interested in this role?
              </h3>

              <button
                onClick={handleApplyClick}
                disabled={userLoading || profileLoading}
                className={clsx(
                  "w-full py-3.5 font-semibold rounded-lg transition-all flex items-center justify-center gap-2",
                  userLoading || profileLoading
                    ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                    : "bg-primary text-white hover:bg-primary-hover"
                )}
              >
                {userLoading || profileLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Loading...
                  </>
                ) : isLoggedIn ? (
                  hasProfile ? (
                    <>
                      <Send className="w-5 h-5" />
                      Apply Now
                    </>
                  ) : (
                    <>
                      <Users className="w-5 h-5" />
                      Create Profile & Apply
                    </>
                  )
                ) : (
                  <>
                    <Shield className="w-5 h-5" />
                    Sign In to Apply
                  </>
                )}
              </button>

              {!isLoggedIn && (
                <div className="mt-4 space-y-4">
                  {/* Or Divider */}
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-200" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="px-2 bg-white text-slate-400">or</span>
                    </div>
                  </div>

                  {/* Apply as Guest */}
                  <button
                    onClick={() => setShowGuestModal(true)}
                    className="w-full py-3 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
                  >
                    <UserPlus className="w-5 h-5" />
                    Apply as Guest
                  </button>

                  <p className="text-xs text-slate-500 text-center">
                    No account needed. Just upload your CV and apply.
                  </p>
                </div>
              )}

              {isLoggedIn && !hasProfile && !profileLoading && (
                <p className="mt-4 text-sm text-slate-500 text-center">
                  Complete your profile to apply
                </p>
              )}

              {/* Share Action */}
              <div className="flex items-center justify-center mt-6 pt-6 border-t border-slate-100">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(window.location.href);
                    setLinkCopied(true);
                    setTimeout(() => setLinkCopied(false), 2000);
                  }}
                  className={clsx(
                    "flex items-center gap-1.5 text-sm transition-all",
                    linkCopied
                      ? "text-green-600"
                      : "text-slate-500 hover:text-primary"
                  )}
                >
                  {linkCopied ? (
                    <>
                      <Check className="w-4 h-4" />
                      Copied to clipboard
                    </>
                  ) : (
                    <>
                      <LinkIcon className="w-4 h-4" />
                      Share Job
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Company Info Card */}
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h3 className="text-lg font-bold text-slate-900 mb-4">
                About {job.company.name}
              </h3>

              <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 rounded-lg bg-slate-50 flex items-center justify-center">
                  <img
                    src="/Logomark.svg"
                    alt={job.company.name}
                    className="w-8 h-8"
                  />
                </div>
                <div>
                  <p className="font-semibold text-slate-900">{job.company.name}</p>
                  <p className="text-sm text-slate-500">IT Services, Solutions &amp; Consulting</p>
                </div>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed mb-4">
                SecureMax is an IT Services, Solutions and Consulting company helping businesses
                modernize their technology infrastructure. We deliver secure, scalable solutions
                with a focus on innovation and client success.
              </p>

              {job.company.website && (
                <a
                  href={job.company.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
                >
                  <Globe className="w-4 h-4" />
                  Visit Website
                </a>
              )}
            </div>
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Apply Button */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 p-4">
        {isLoggedIn ? (
          <button
            onClick={handleApplyClick}
            disabled={userLoading || profileLoading}
            className={clsx(
              "w-full py-3.5 font-semibold rounded-lg transition-all flex items-center justify-center gap-2",
              userLoading || profileLoading
                ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                : "bg-primary text-white hover:bg-primary-hover"
            )}
          >
            {userLoading || profileLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Loading...
              </>
            ) : hasProfile ? (
              <>
                <Send className="w-5 h-5" />
                Apply Now
              </>
            ) : (
              <>
                <Users className="w-5 h-5" />
                Create Profile & Apply
              </>
            )}
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={handleApplyClick}
              className="flex-1 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors flex items-center justify-center gap-2"
            >
              <Shield className="w-5 h-5" />
              Sign In
            </button>
            <button
              onClick={() => setShowGuestModal(true)}
              className="flex-1 py-3 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
            >
              <UserPlus className="w-5 h-5" />
              Apply as Guest
            </button>
          </div>
        )}
      </div>

      {/* Apply Modal */}
      {showApplyModal && profileData?.data && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Apply for {job.title}</h2>
                <p className="text-sm text-slate-500 mt-1">at {job.company.name}</p>
              </div>
              <button
                onClick={() => setShowApplyModal(false)}
                className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {applyError && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600 flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  {applyError}
                </div>
              )}

              {/* Profile Summary */}
              <div className="bg-slate-50 rounded-lg p-4">
                <p className="text-xs text-slate-500 uppercase tracking-wide mb-2">Applying as</p>
                <p className="font-semibold text-slate-900">{profileData.data.fullName}</p>
                <p className="text-sm text-slate-600">{profileData.data.email}</p>
                {profileData.data.currentTitle && (
                  <p className="text-sm text-slate-500 mt-1">
                    {profileData.data.currentTitle}
                    {profileData.data.currentCompany && ` at ${profileData.data.currentCompany}`}
                  </p>
                )}
              </div>

              {/* CV Upload Section */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  CV / Resume <span className="text-slate-400 font-normal">(Recommended)</span>
                </label>

                {/* Show existing profile resume if no new file selected */}
                {!cvFile && profileData.data.attachments && profileData.data.attachments.length > 0 && (
                  <div className="bg-green-50 rounded-lg p-4 flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <FileText className="w-5 h-5 text-green-600" />
                      <div>
                        <p className="text-xs text-green-600 uppercase tracking-wide">Profile resume</p>
                        <p className="text-sm font-medium text-green-900">
                          {profileData.data.attachments[0].fileName}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* File upload area */}
                <div
                  className={clsx(
                    "relative border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors",
                    cvFile
                      ? "border-primary bg-primary/5"
                      : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                  )}
                  onClick={() => document.getElementById("cv-upload")?.click()}
                >
                  <input
                    id="cv-upload"
                    type="file"
                    accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={handleCvFileChange}
                    className="hidden"
                  />

                  {cvFile ? (
                    <div className="flex items-center justify-center gap-3">
                      <FileText className="w-5 h-5 text-primary" />
                      <div className="text-left">
                        <p className="text-sm font-medium text-primary">{cvFileName}</p>
                        <p className="text-xs text-slate-500">Click to change file</p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCvFile(null);
                          setCvFileName("");
                        }}
                        className="ml-2 p-1 hover:bg-slate-100 rounded"
                      >
                        <X className="w-4 h-4 text-slate-400" />
                      </button>
                    </div>
                  ) : (
                    <div>
                      <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                      <p className="text-sm text-slate-600">
                        {profileData.data.attachments?.length
                          ? "Upload a different CV to use for this application"
                          : "Upload your CV (PDF, DOC, DOCX)"}
                      </p>
                      <p className="text-xs text-slate-400 mt-1">Max 10MB</p>
                    </div>
                  )}
                </div>

                {/* Hint about CV parsing */}
                <p className="text-xs text-slate-500 mt-2 flex items-center gap-1">
                  <Zap className="w-3 h-3" />
                  {profileData.data.attachments?.length
                    ? "Upload a tailored CV or use your profile resume above"
                    : "We'll extract your experience and skills from your CV"}
                </p>
              </div>

              {/* Cover Letter */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Cover Letter <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  value={coverLetter}
                  onChange={(e) => setCoverLetter(e.target.value)}
                  rows={5}
                  placeholder="Tell us why you're interested in this role and what makes you a great fit..."
                  className="w-full px-4 py-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none transition-all"
                />
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 flex gap-3">
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
                disabled={isSubmitting}
                className="flex-1 py-3 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmitApplication}
                disabled={isSubmitting}
                className="flex-1 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send className="w-5 h-5" />
                    Submit Application
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Guest Application Modal */}
      {showGuestModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[90vh] overflow-hidden">
            <div className="p-6 pb-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <img src="/Logomark.svg" alt="SecureMax" className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Apply for {job.title}</h2>
                    <p className="text-sm text-slate-500">at {job.company.name}</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowGuestModal(false)}
                  className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors -mt-1 -mr-1"
                >
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>
            </div>

            <div className="px-6 pb-6">
              <GuestApplicationForm
                jobId={jobId}
                jobTitle={job.title}
                companyName={job.company.name}
                source={applicationSource}
                onSuccess={() => {
                  setShowGuestModal(false);
                  setGuestSuccess(true);
                }}
                onCancel={() => setShowGuestModal(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="bg-slate-900 text-white mt-16 lg:mb-0 mb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center">
              <img
                src="/SM_Logo.png"
                alt="SecureMax"
                className="h-10 w-auto brightness-0 invert"
              />
            </div>
            <p className="text-sm text-slate-500">
              © {new Date().getFullYear()} SecureMax. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
