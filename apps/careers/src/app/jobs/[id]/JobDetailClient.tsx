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
  Banknote,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Globe,
  ChevronRight,
  Send,
  FileText,
  X,
  UserPlus,
  Upload,
  Check,
  Link as LinkIcon,
  LogIn,
  ListChecks,
  UserCheck,
  Wrench,
  Gift,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { clsx } from "clsx";
import { GuestApplicationForm } from "@/components/GuestApplicationForm";
import {
  ApplicantDetailsFields,
  type ApplicantDetailsErrors,
  type ApplicantDetailsValue,
} from "@/components/ApplicantDetailsFields";
import { linkedInHandle, validateApplicantDetails } from "@/lib/applicant-details";
import { joinPhone, splitPhone } from "@/lib/phone";
import { parseJobDescription, type DescriptionBlock } from "@/lib/job-format";
import { useDialog } from "@/hooks/useDialog";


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
  applications?: {
    id: string;
    status: string;
    appliedAt: string;
    job: { id: string } | null;
  }[];
}

interface CandidateProfile {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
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
  if (diffDays < 30) {
    const w = Math.floor(diffDays / 7);
    return `${w} ${w === 1 ? "week" : "weeks"} ago`;
  }
  const m = Math.floor(diffDays / 30);
  return `${m} ${m === 1 ? "month" : "months"} ago`;
};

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

  // Cheap sign-in check first, so anonymous visitors make no authenticated calls.
  const { data: sessionData, isLoading: sessionLoading } = useSWR<{
    success: boolean;
    data: { authenticated: boolean };
  }>("/api/portal/auth/session", { revalidateOnFocus: false });
  const isLoggedIn = Boolean(sessionData?.data?.authenticated);

  const {
    data: userData,
    isLoading: meLoading,
    mutate: refreshUser,
  } = useSWR<{ success: boolean; data: UserData }>(isLoggedIn ? "/api/portal/auth/me" : null, {
    revalidateOnFocus: false,
  });
  const userLoading = sessionLoading || meLoading;

  const job = data?.data;
  const existingApplication = userData?.data?.applications?.find(
    (application) => application.job?.id === jobId && application.status !== "WITHDRAWN"
  );

  const { data: profileData, isLoading: profileLoading } = useSWR<{ success: boolean; data: CandidateProfile | null }>(
    isLoggedIn ? "/api/portal/my-profile" : null
  );

  const savedCvName = profileData?.data?.resumeFileName || null;

  const [showApplyModal, setShowApplyModal] = useState(false);
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const applyDialogRef = useDialog(() => setShowApplyModal(false), {
    open: showApplyModal && !!profileData?.data,
    preventClose: isSubmitting,
  });
  const guestDialogRef = useDialog(() => setShowGuestModal(false), { open: showGuestModal });
  const [applyError, setApplyError] = useState("");
  const [applySuccess, setApplySuccess] = useState(false);
  const [guestSuccess, setGuestSuccess] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [linkCopied, setLinkCopied] = useState(false);
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [cvFileName, setCvFileName] = useState<string>("");
  const [details, setDetails] = useState<ApplicantDetailsValue>(() => ({
    ...splitPhone(null),
    location: "",
    linkedinUrl: "",
  }));
  const [detailErrors, setDetailErrors] = useState<ApplicantDetailsErrors>({});

  const handleApplyClick = () => {
    const sourceParam = urlSource ? `?source=${urlSource}` : "";
    const jobPageUrl = `/jobs/${jobId}${sourceParam}`;

    if (!isLoggedIn) {
      const returnUrl = encodeURIComponent(jobPageUrl);
      router.push(`/portal/login?returnUrl=${returnUrl}`);
      return;
    }

    // Start from what's on their profile, so most people only check and submit.
    const profile = profileData?.data;
    setDetails({
      ...splitPhone(profile?.phone),
      location: profile?.location || "",
      linkedinUrl: linkedInHandle(profile?.linkedinUrl),
    });
    setDetailErrors({});
    setShowApplyModal(true);
  };

  const handleSubmitApplication = async () => {
    if (!job || !profileData?.data) return;
    const phone = joinPhone(details.callingCode, details.localNumber);
    const checked = validateApplicantDetails({ phone, location: details.location, linkedinUrl: details.linkedinUrl });
    setDetailErrors("errors" in checked ? checked.errors : {});
    if ("errors" in checked) return;
    if (!cvFile && !savedCvName) {
      setApplyError("Please attach your CV");
      return;
    }

    setIsSubmitting(true);
    setApplyError("");

    try {
      // Build FormData for the request (matching new API format)
      const formData = new FormData();
      formData.append("jobId", jobId);
      formData.append("source", applicationSource);
      formData.append("phone", phone);
      formData.append("location", details.location.trim());
      if (details.linkedinUrl.trim()) formData.append("linkedinUrl", details.linkedinUrl.trim());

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
      void refreshUser();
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
        <SiteHeader isLoggedIn={false} />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)]">
          <div className="text-center">
            <Loader2 className="w-10 h-10 animate-spin text-primary mx-auto mb-4" />
            <p className="text-ink-muted">Loading job details...</p>
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error || !job) {
    return (
      <div className="min-h-screen bg-white">
        <SiteHeader isLoggedIn={false} />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)] px-4">
          <div className="bg-white rounded-2xl border border-line p-8 max-w-md w-full text-center">
            <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-8 h-8 text-red-500" />
            </div>
            <h1 className="text-2xl font-bold text-ink mb-2">Job Not Found</h1>
            <p className="text-ink-muted mb-6">
              {data?.error || "This position may no longer be available."}
            </p>
            <Link
              href="/"
              className="btn-accent"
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
        <SiteHeader isLoggedIn={!!isLoggedIn} />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)] px-4">
          <div className="bg-white rounded-2xl border border-line p-8 max-w-lg w-full text-center">
            <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <Clock className="w-8 h-8 text-amber-600" />
            </div>
            <h1 className="text-2xl font-bold text-ink mb-3">
              Not Accepting Applications
            </h1>
            <p className="text-ink-muted mb-2">
              <span className="font-semibold">{job.title}</span> at {job.company.name}
            </p>
            <p className="text-ink-muted text-sm mb-8">
              This position is temporarily paused. Check back later.
            </p>
            <Link
              href="/"
              className="btn-accent"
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
        <SiteHeader isLoggedIn={!!isLoggedIn} />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)] px-4">
          <div className="bg-white rounded-2xl border border-line p-8 max-w-lg w-full text-center">
            <div className="w-16 h-16 bg-black/[0.04] rounded-full flex items-center justify-center mx-auto mb-6">
              <AlertCircle className="w-8 h-8 text-ink-muted" />
            </div>
            <h1 className="text-2xl font-bold text-ink mb-3">Position Closed</h1>
            <p className="text-ink-muted mb-2">
              <span className="font-semibold">{job.title}</span> at {job.company.name}
            </p>
            <p className="text-ink-muted text-sm mb-8">
              This role is no longer available. Explore other opportunities below.
            </p>
            <Link
              href="/"
              className="btn-accent"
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
        <SiteHeader isLoggedIn={!!isLoggedIn} />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)] px-4">
          <div className="bg-white rounded-2xl border border-line p-8 max-w-lg w-full text-center">
            <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 className="w-10 h-10 text-green-600" />
            </div>
            <h1 className="text-2xl font-bold text-ink mb-3">Application sent</h1>
            <p className="text-ink-muted mb-8">
              Thank you for applying for <span className="font-semibold text-ink">{job.title}</span> at{" "}
              {job.company.name}. Our recruiters read every application, and we&apos;ll be in touch about next steps.
            </p>

            <div className="bg-black/[0.04] rounded-lg p-4 mb-8">
              <p className="text-sm text-ink-muted">
                Track your application status in your candidate portal.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                href="/portal"
                className="btn-accent flex-1"
              >
                View my applications
              </Link>
              <Link
                href="/"
                className="btn-secondary flex-1"
              >
                Browse more roles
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
        <SiteHeader isLoggedIn={false} />
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)] px-4">
          <div className="bg-white rounded-2xl border border-line p-8 max-w-lg w-full text-center animate-fadeIn">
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

            <h1 className="text-2xl font-bold text-ink mb-3 animate-slideUp" style={{ animationDelay: '0.2s' }}>
              Application sent
            </h1>
            <p className="text-ink-muted mb-6 animate-slideUp" style={{ animationDelay: '0.3s' }}>
              Thank you for applying for <span className="font-semibold text-ink">{job.title}</span> at{" "}
              {job.company.name}. Our recruiters read every application, and we&apos;ll be in touch about next steps.
            </p>

            <div className="bg-primary/5 border border-primary/10 rounded-lg p-4 mb-8 animate-slideUp" style={{ animationDelay: '0.5s' }}>
              <div className="flex items-center gap-3 mb-2">
                <UserPlus className="w-5 h-5 text-primary" />
                <p className="text-sm font-medium text-ink">
                  Want to track your application?
                </p>
              </div>
              <p className="text-sm text-ink-muted mb-4">
                Create a free account to view your application status and apply to more jobs with one click.
              </p>
              <Link
                href={`/portal/login?returnUrl=${encodeURIComponent(`/jobs/${jobId}`)}`}
                className="btn-accent btn-sm"
              >
                <UserPlus className="w-4 h-4" />
                Create account
              </Link>
            </div>

            <Link
              href="/"
              className="btn-secondary animate-slideUp"
              style={{ animationDelay: '0.6s' }}
            >
              Browse more roles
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

  const salary = formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency);

  // Turn the free-text description into clear, fixed sections. Recruiters often repeat
  // perks or requirements inside the description, so matching sections are merged
  // into the structured lists instead of showing twice.
  const DO_HEADING = /(you('| wi)ll do|responsibilit|day[- ]to[- ]day|the role involves|what you do)/i;
  const NEED_HEADING = /(requirement|looking for|qualification|you have|you bring|about you|must have)/i;
  const OFFER_HEADING = /(offer|benefit|perk|what you get|why join|we give)/i;

  const intro: DescriptionBlock[] = [];
  const doItems: string[] = [];
  const extraNeeds: string[] = [];
  const extraOffers: string[] = [];
  const otherSections: { title: string; blocks: DescriptionBlock[] }[] = [];
  let bucket: "intro" | "do" | "need" | "offer" | "other" = "intro";
  for (const block of job.description ? parseJobDescription(job.description) : []) {
    if (block.kind === "heading") {
      bucket = DO_HEADING.test(block.text)
        ? "do"
        : NEED_HEADING.test(block.text)
          ? "need"
          : OFFER_HEADING.test(block.text)
            ? "offer"
            : "other";
      if (bucket === "other") otherSections.push({ title: block.text, blocks: [] });
      continue;
    }
    const items = block.kind === "list" ? block.items : [block.text];
    if (bucket === "intro") intro.push(block);
    else if (bucket === "do") doItems.push(...items);
    else if (bucket === "need") extraNeeds.push(...items);
    else if (bucket === "offer") extraOffers.push(...items);
    else otherSections[otherSections.length - 1].blocks.push(block);
  }

  // Drop exact repeats, and drop a short item when a longer one already says the same
  // thing ("Medical insurance" vs "Medical insurance for you and your family").
  const words = (text: string) => new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  const dedupe = (list: string[]) => {
    const unique = list.filter(
      (item, i) => item.trim() && list.findIndex((x) => x.trim().toLowerCase() === item.trim().toLowerCase()) === i
    );
    return unique.filter((item) => {
      const mine = words(item);
      return !unique.some((other) => {
        if (other === item || other.length <= item.length) return false;
        const theirs = words(other);
        return [...mine].every((w) => theirs.has(w));
      });
    });
  };
  const needs = dedupe([...(job.requirements ?? []), ...extraNeeds]);
  const offers = dedupe([...(job.benefits ?? []), ...extraOffers]);
  const mustSkills = job.requiredSkills ?? [];
  const niceSkills = job.preferredSkills ?? [];

  return (
    <div className="min-h-screen bg-surface/60">
      <SiteHeader isLoggedIn={!!isLoggedIn} />

      {/* Job header */}
      <section className="relative overflow-hidden border-b border-line bg-white">
        <div className="bg-grid absolute inset-0 [mask-image:linear-gradient(to_bottom,#000_30%,transparent)]" aria-hidden />
        <div className="relative mx-auto max-w-content px-5 pb-10 pt-8 sm:px-8 lg:px-12 lg:pb-14 lg:pt-10">
          <nav aria-label="Breadcrumb" className="mb-8 flex items-center gap-2 text-sm text-ink-muted">
            <Link href="/#roles" className="inline-flex items-center gap-1.5 transition-colors hover:text-ink">
              <ArrowLeft className="h-4 w-4" aria-hidden />
              All roles
            </Link>
            <ChevronRight className="h-4 w-4 text-ink-soft" aria-hidden />
            <span className="truncate font-medium text-ink">{job.title}</span>
          </nav>

          {job.department && <p className="eyebrow mb-4">{job.department}</p>}
          <h1 className="max-w-4xl text-[34px] font-semibold leading-[1.05] tracking-tightest text-ink sm:text-[48px] lg:text-[56px]">
            {job.title}
          </h1>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {job.location && (
              <span className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-black/[0.045] px-3.5 text-sm text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
                <MapPin className="h-3.5 w-3.5 text-ink-muted" aria-hidden />
                {job.location}
              </span>
            )}
            {job.employmentType && (
              <span className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-black/[0.045] px-3.5 text-sm text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
                <Briefcase className="h-3.5 w-3.5 text-ink-muted" aria-hidden />
                {formatEmploymentType(job.employmentType)}
              </span>
            )}
            <span className="inline-flex h-9 items-center gap-1.5 px-2 text-sm text-ink-muted">
              <Clock className="h-3.5 w-3.5" aria-hidden />
              Posted {getTimeAgo(job.createdAt).toLowerCase()}
            </span>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="mx-auto max-w-content px-5 py-10 sm:px-8 lg:px-12 lg:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Job Details */}
          <div className="lg:col-span-2 space-y-6">
            {/* At a glance: the things people want to know before reading further */}
            <section className="grid overflow-hidden rounded-2xl border border-line bg-white sm:grid-cols-3">
              <Glance icon={Banknote} label="Pay">
                {salary ? (
                  <>
                    <p className="text-[17px] font-semibold leading-snug tracking-[-0.01em] text-ink">{salary}</p>
                    <p className="mt-1 text-[13px] text-ink-muted">Per month{offers.length > 0 ? `, plus ${offers.length} ${offers.length === 1 ? "perk" : "perks"}` : ""}</p>
                  </>
                ) : (
                  <>
                    <p className="text-[17px] font-semibold leading-snug text-ink">Not listed</p>
                    <p className="mt-1 text-[13px] text-ink-muted">{offers.length > 0 ? `${offers.length} ${offers.length === 1 ? "perk" : "perks"} listed below` : "Ask the recruiter when they reach out"}</p>
                  </>
                )}
              </Glance>
              <Glance icon={MapPin} label="Where you'll work">
                <p className="text-[17px] font-semibold leading-snug tracking-[-0.01em] text-ink">{job.location || "To be confirmed"}</p>
                <p className="mt-1 text-[13px] text-ink-muted">
                  {[job.employmentType && formatEmploymentType(job.employmentType), job.department && `${job.department} team`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </Glance>
              <Glance icon={Timer} label="Applying">
                <p className="text-[17px] font-semibold leading-snug tracking-[-0.01em] text-ink">A few minutes</p>
                <p className="mt-1 text-[13px] text-ink-muted">Just your CV (PDF or Word). No account needed.</p>
              </Glance>
            </section>

            {intro.length > 0 && (
              <SectionCard icon={FileText} title="About the role" hint="The short version">
                <div className="space-y-3 text-[15.5px] leading-relaxed text-ink/80">
                  {intro.map((block, i) =>
                    block.kind === "list" ? (
                      <BulletList key={i} items={block.items} />
                    ) : (
                      <p key={i}>{block.kind === "heading" ? block.text : block.text}</p>
                    )
                  )}
                </div>
              </SectionCard>
            )}

            {doItems.length > 0 && (
              <SectionCard icon={ListChecks} title="What you'll do" hint="Your day to day in this role">
                <BulletList items={doItems} />
              </SectionCard>
            )}

            {needs.length > 0 && (
              <SectionCard icon={UserCheck} title="What we're looking for" hint="You should have most of these">
                <ul className="space-y-3">
                  {needs.map((req) => (
                    <li key={req} className="flex items-start gap-3 text-[15.5px] text-ink/85">
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-black/[0.05]">
                        <Check className="h-3 w-3 text-ink" strokeWidth={2.25} aria-hidden="true" />
                      </span>
                      {req}
                    </li>
                  ))}
                </ul>
              </SectionCard>
            )}

            {(mustSkills.length > 0 || niceSkills.length > 0) && (
              <SectionCard icon={Wrench} title="Skills and tools" hint="What you'll work with">
                {mustSkills.length > 0 && (
                  <div>
                    <p className="mb-2.5 text-[13px] font-medium text-ink">Needed</p>
                    <div className="flex flex-wrap gap-2">
                      {mustSkills.map((skill) => (
                        <span
                          key={skill}
                          className="inline-flex h-9 items-center rounded-[10px] bg-black/[0.05] px-3.5 text-[14px] font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {niceSkills.length > 0 && (
                  <div className={mustSkills.length > 0 ? "mt-5" : ""}>
                    <p className="mb-2.5 text-[13px] font-medium text-ink">A bonus, not a must</p>
                    <div className="flex flex-wrap gap-2">
                      {niceSkills.map((skill) => (
                        <span
                          key={skill}
                          className="inline-flex h-9 items-center rounded-[10px] px-3.5 text-[14px] text-ink-muted shadow-[inset_0_0_0_1px_rgba(11,11,15,0.1)]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </SectionCard>
            )}

            {offers.length > 0 && (
              <SectionCard icon={Gift} title="What you get" hint={salary ? "Alongside the salary" : "Pay and perks"}>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {offers.map((benefit) => (
                    <div
                      key={benefit}
                      className="flex items-center gap-3 rounded-xl bg-black/[0.03] px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]"
                    >
                      <Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={2.25} aria-hidden="true" />
                      <span className="text-[15px] text-ink">{benefit}</span>
                    </div>
                  ))}
                </div>
              </SectionCard>
            )}

            {otherSections.map((section) => (
              <SectionCard key={section.title} icon={FileText} title={section.title}>
                <div className="space-y-3 text-[15.5px] leading-relaxed text-ink/80">
                  {section.blocks.map((block, i) =>
                    block.kind === "list" ? <BulletList key={i} items={block.items} /> : <p key={i}>{block.kind === "heading" ? block.text : block.text}</p>
                  )}
                </div>
              </SectionCard>
            ))}
          </div>

          {/* Right Column - Sidebar */}
          <div className="lg:col-span-1">
            {/* Apply Card - Sticky */}
            <div className="sticky top-24 space-y-6">
            <div className="bg-white rounded-2xl border border-line p-6">
              <h3 className="mb-4 text-[17px] font-semibold tracking-[-0.01em] text-ink">
                Interested in this role?
              </h3>

              {existingApplication ? (
                <AppliedNotice appliedAt={existingApplication.appliedAt} />
              ) : (
              <button
                onClick={handleApplyClick}
                disabled={userLoading || profileLoading}
                className="btn-accent w-full"
              >
                {userLoading || profileLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Loading...
                  </>
                ) : isLoggedIn ? (
                  <>
                    <Send className="h-[18px] w-[18px]" />
                    Apply now
                  </>
                ) : (
                  <>
                    <LogIn className="h-[18px] w-[18px]" />
                    Sign in to apply
                  </>
                )}
              </button>
              )}

              {!isLoggedIn && (
                <div className="mt-4 space-y-4">
                  {/* Or Divider */}
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-line" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="px-2 bg-white text-ink-soft">or</span>
                    </div>
                  </div>

                  {/* Apply as a guest */}
                  <button
                    onClick={() => setShowGuestModal(true)}
                    className="btn-secondary w-full"
                  >
                    <UserPlus className="h-[18px] w-[18px]" />
                    Apply as a guest
                  </button>

                  <p className="text-xs text-ink-muted text-center">
                    No account needed. Just upload your CV and apply.
                  </p>
                </div>
              )}


              {/* Share Action */}
              <div className="flex items-center justify-center mt-6 pt-6 border-t border-line">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(window.location.href);
                    setLinkCopied(true);
                    setTimeout(() => setLinkCopied(false), 2000);
                  }}
                  className={clsx("btn-ghost", linkCopied && "text-emerald-700")}
                >
                  {linkCopied ? (
                    <>
                      <Check className="w-4 h-4" />
                      Copied to clipboard
                    </>
                  ) : (
                    <>
                      <LinkIcon className="w-4 h-4" />
                      Share this role
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Company Info Card */}
            <div className="bg-white rounded-2xl border border-line p-6">
              <h3 className="mb-4 text-[17px] font-semibold tracking-[-0.01em] text-ink">
                About {job.company.name}
              </h3>

              <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 rounded-lg bg-black/[0.04] flex items-center justify-center">
                  <img
                    src="/brand/securemax-logomark.svg"
                    alt={job.company.name}
                    className="w-8 h-8"
                  />
                </div>
                <div>
                  <p className="font-semibold text-ink">{job.company.name}</p>
                  <p className="text-sm text-ink-muted">IT Services, Solutions &amp; Consulting</p>
                </div>
              </div>

              <p className="text-sm text-ink-muted leading-relaxed mb-4">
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
                  Visit our website
                </a>
              )}
            </div>
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Apply Button */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-line p-4">
        {existingApplication ? (
          <AppliedNotice appliedAt={existingApplication.appliedAt} compact />
        ) : isLoggedIn ? (
          <button
            onClick={handleApplyClick}
            disabled={userLoading || profileLoading}
            className="btn-accent w-full"
          >
            {userLoading || profileLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Loading...
              </>
            ) : (
              <>
                <Send className="h-[18px] w-[18px]" />
                Apply now
              </>
            )}
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={handleApplyClick}
              className="btn-accent flex-1"
            >
              <LogIn className="h-[18px] w-[18px]" />
              Sign in
            </button>
            <button
              onClick={() => setShowGuestModal(true)}
              className="btn-secondary flex-1"
            >
              <UserPlus className="w-5 h-5" />
              Apply as a guest
            </button>
          </div>
        )}
      </div>

      {/* Apply Modal */}
      {showApplyModal && profileData?.data && (
        <div ref={applyDialogRef} role="dialog" aria-modal="true" className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-line flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-ink">Apply for {job.title}</h2>
                <p className="text-sm text-ink-muted mt-1">at {job.company.name}</p>
              </div>
              <button
                onClick={() => setShowApplyModal(false)}
                className="p-2 hover:bg-black/[0.04] rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-ink-soft" />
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
              <div className="bg-black/[0.04] rounded-lg p-4">
                <p className="text-xs text-ink-muted uppercase tracking-wide mb-2">Applying as</p>
                <p className="font-semibold text-ink">{profileData.data.fullName}</p>
                <p className="text-sm text-ink-muted">{profileData.data.email}</p>
                {profileData.data.currentTitle && (
                  <p className="text-sm text-ink-muted mt-1">
                    {profileData.data.currentTitle}
                    {profileData.data.currentCompany && ` at ${profileData.data.currentCompany}`}
                  </p>
                )}
              </div>

              <ApplicantDetailsFields
                idPrefix="apply"
                value={details}
                onChange={(next) => {
                  setDetails(next);
                  setDetailErrors({});
                }}
                errors={detailErrors}
              />

              {/* CV Upload Section */}
              <div>
                <label className="block text-sm font-medium text-ink mb-2">
                  CV {savedCvName ? <span className="text-ink-soft font-normal">(saved CV is used unless you upload another)</span> : <span className="text-primary-600">*</span>}
                </label>

                {/* Show existing profile resume if no new file selected */}
                {!cvFile && savedCvName && (
                  <div className="bg-green-50 rounded-lg p-4 flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <FileText className="w-5 h-5 text-green-600" />
                      <div>
                        <p className="text-xs text-green-600 uppercase tracking-wide">Your saved CV</p>
                        <p className="text-sm font-medium text-green-900">{savedCvName}</p>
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
                      : "border-line hover:border-[#c6c6cd] hover:bg-black/[0.04]"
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
                        <p className="text-xs text-ink-muted">Click to change file</p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCvFile(null);
                          setCvFileName("");
                        }}
                        className="ml-2 p-1 hover:bg-black/[0.04] rounded"
                      >
                        <X className="w-4 h-4 text-ink-soft" />
                      </button>
                    </div>
                  ) : (
                    <div>
                      <Upload className="w-8 h-8 text-ink-soft mx-auto mb-2" />
                      <p className="text-sm text-ink-muted">
                        {savedCvName
                          ? "Upload a different CV for this application"
                          : "Upload your CV (PDF, DOC, DOCX)"}
                      </p>
                      <p className="text-xs text-ink-soft mt-1">Max 10MB</p>
                    </div>
                  )}
                </div>

                <p className="text-xs text-ink-muted mt-2">
                  The hiring team sees your CV exactly as you upload it.
                </p>
              </div>

              {/* Cover Letter */}
              <div>
                <label className="block text-sm font-medium text-ink mb-2">
                  Cover Letter <span className="text-ink-soft font-normal">(Optional)</span>
                </label>
                <textarea
                  value={coverLetter}
                  onChange={(e) => setCoverLetter(e.target.value)}
                  rows={5}
                  placeholder="Tell us why you're interested in this role and what makes you a great fit..."
                  className="input-area"
                />
              </div>
            </div>

            <div className="p-6 border-t border-line flex gap-3">
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
                disabled={isSubmitting}
                className="flex-1 py-3 border border-line text-ink font-medium rounded-lg hover:bg-black/[0.04] transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmitApplication}
                disabled={isSubmitting}
                className="btn-accent flex-1"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send className="h-[18px] w-[18px]" />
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
        <div ref={guestDialogRef} role="dialog" aria-modal="true" className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 pb-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <img src="/brand/securemax-logomark.svg" alt="SecureMax" className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-ink">Apply for {job.title}</h2>
                    <p className="text-sm text-ink-muted">at {job.company.name}</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowGuestModal(false)}
                  className="p-1.5 hover:bg-black/[0.04] rounded-lg transition-colors -mt-1 -mr-1"
                >
                  <X className="w-5 h-5 text-ink-soft" />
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

      <div className="mb-20 lg:mb-0">
        <SiteFooter />
      </div>
    </div>
  );
}

/** Shown instead of the apply button when the signed-in candidate already applied. */
function Glance({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="border-line p-5 [&:not(:last-child)]:border-b sm:[&:not(:last-child)]:border-b-0 sm:[&:not(:last-child)]:border-r">
      <p className="mb-2.5 flex items-center gap-2 text-[12.5px] font-medium text-ink-muted">
        <Icon className="h-4 w-4" aria-hidden="true" />
        {label}
      </p>
      {children}
    </div>
  );
}

function SectionCard({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-6 md:p-7">
      <div className="mb-5 flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-black/[0.045] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-[18px] font-semibold leading-tight tracking-[-0.015em] text-ink">{title}</h2>
          {hint && <p className="mt-0.5 text-[13px] text-ink-muted">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item} className="flex gap-3 text-[15.5px] leading-relaxed text-ink/85">
          <span className="mt-[10px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function AppliedNotice({ appliedAt, compact = false }: { appliedAt: string; compact?: boolean }) {
  const date = new Date(appliedAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return (
    <div
      className={clsx(
        "rounded-lg border border-green-200 bg-green-50 text-green-800",
        compact ? "flex items-center justify-between gap-3 px-4 py-3" : "p-4"
      )}
    >
      <div className="flex items-center gap-2">
        <CheckCircle2 className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
        <p className="text-sm font-medium">You applied on {date}</p>
      </div>
      <Link
        href="/portal"
        className={clsx(
          "text-sm font-semibold text-green-900 underline-offset-2 hover:underline",
          compact ? "" : "mt-2 inline-block"
        )}
      >
        Track your application
      </Link>
    </div>
  );
}
