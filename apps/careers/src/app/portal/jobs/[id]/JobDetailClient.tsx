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

const fetcher = (url: string) => fetch(url, { credentials: "include" }).then((res) => res.json());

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

export default function JobDetailClient({ initialAppliedJobIds }: JobDetailClientProps) {
  const params = useParams();
  const router = useRouter();
  const jobId = params.id as string;

  const { data, isLoading, error } = useSWR<{ success: boolean; data: Job; error?: string }>(
    `/api/careers/jobs/${jobId}`,
    fetcher
  );

  const { data: userData, error: userError } = useSWR<{ success: boolean; data: UserData & { applications?: Application[] } }>(
    "/api/portal/auth/me",
    fetcher,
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
    fetcher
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
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [cvFileName, setCvFileName] = useState<string>("");

  const handleApplyClick = () => {
    if (!hasProfile) {
      // Redirect to My Profile page to complete profile before applying
      const returnUrl = encodeURIComponent(`/portal/jobs/${jobId}`);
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
      const formData = new FormData();
      formData.append("jobId", jobId);
      formData.append("source", "CAREERS_PAGE");
      if (coverLetter) formData.append("coverLetter", coverLetter);
      if (cvFile) formData.append("cv", cvFile);

      const response = await fetch("/api/careers/apply", {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Failed to submit application");

      setApplySuccess(true);
      setShowApplyModal(false);
      setCvFile(null);
      setCvFileName("");
      setCoverLetter("");
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : "Failed to submit application");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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
      setCvFile(file);
      setCvFileName(file.name);
      setApplyError("");
    }
  };

  if (isLoading) {
    return (
      <PortalLayout>
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="text-center">
            <Loader2 className="w-10 h-10 animate-spin text-primary mx-auto mb-4" />
            <p className="text-slate-600">Loading job details...</p>
          </div>
        </div>
      </PortalLayout>
    );
  }

  if (error || !job) {
    return (
      <PortalLayout>
        <div className="min-h-[60vh] flex items-center justify-center px-4">
          <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-md w-full text-center">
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
          <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-lg w-full text-center">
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
          <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-lg w-full text-center">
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
          <div className="bg-white rounded-xl border border-slate-200 p-8 max-w-lg w-full text-center">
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

        <div className="bg-white rounded-xl border border-slate-200 p-6 mb-8">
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
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-green-50 rounded-lg flex items-center justify-center"><DollarSign className="w-6 h-6 text-green-600" /></div>
                  <div><p className="text-sm text-slate-500">Salary Range</p><p className="text-xl font-bold text-slate-900">{formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)}</p></div>
                </div>
              </div>
            )}
            {job.description && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><FileText className="w-5 h-5 text-primary" />About the Role</h2>
                <div className="prose prose-slate max-w-none"><p className="text-slate-600 leading-relaxed whitespace-pre-line">{job.description}</p></div>
              </div>
            )}
            {job.requirements && job.requirements.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><Shield className="w-5 h-5 text-primary" />Requirements</h2>
                <ul className="space-y-3">{job.requirements.map((req, idx) => <li key={idx} className="flex items-start gap-3"><div className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5"><CheckCircle2 className="w-3 h-3 text-primary" /></div><span className="text-slate-600">{req}</span></li>)}</ul>
              </div>
            )}
            {job.requiredSkills && job.requiredSkills.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><Zap className="w-5 h-5 text-primary" />Required Skills</h2>
                <div className="flex flex-wrap gap-2">{job.requiredSkills.map((skill, idx) => <span key={idx} className="px-4 py-2 bg-primary/5 text-primary text-sm font-medium rounded-lg border border-primary/10">{skill}</span>)}</div>
              </div>
            )}
            {job.preferredSkills && job.preferredSkills.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><Star className="w-5 h-5 text-amber-500" />Nice to Have</h2>
                <div className="flex flex-wrap gap-2">{job.preferredSkills.map((skill, idx) => <span key={idx} className="px-4 py-2 bg-slate-100 text-slate-700 text-sm font-medium rounded-lg">{skill}</span>)}</div>
              </div>
            )}
            {job.benefits && job.benefits.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 md:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-4 flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-green-500" />Benefits & Perks</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{job.benefits.map((benefit, idx) => <div key={idx} className="flex items-center gap-3 p-3 bg-green-50 rounded-lg"><CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" /><span className="text-slate-700">{benefit}</span></div>)}</div>
              </div>
            )}
          </div>
          <div className="lg:col-span-1">
            <div className="sticky top-24 space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6">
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
              <div className="bg-white rounded-xl border border-slate-200 p-6">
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
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div><h2 className="text-xl font-bold text-slate-900">Apply for {job.title}</h2><p className="text-sm text-slate-500 mt-1">at {job.company.name}</p></div>
              <button onClick={() => setShowApplyModal(false)} className="p-2 hover:bg-slate-100 rounded-lg transition-colors"><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="p-6 space-y-6">
              {applyError && <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600 flex items-center gap-2"><AlertCircle className="w-5 h-5 flex-shrink-0" />{applyError}</div>}
              <div className="bg-slate-50 rounded-lg p-4">
                <p className="text-xs text-slate-500 uppercase tracking-wide mb-2">Applying as</p>
                <p className="font-semibold text-slate-900">{profileData.data.fullName}</p>
                <p className="text-sm text-slate-600">{profileData.data.email}</p>
                {profileData.data.currentTitle && <p className="text-sm text-slate-500 mt-1">{profileData.data.currentTitle}{profileData.data.currentCompany && ` at ${profileData.data.currentCompany}`}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">CV / Resume <span className="text-slate-400 font-normal">(Recommended)</span></label>
                {!cvFile && profileData.data.resumeFileName && (
                  <div className="bg-green-50 rounded-lg p-4 flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3"><FileText className="w-5 h-5 text-green-600" /><div><p className="text-xs text-green-600 uppercase tracking-wide">Profile resume</p><p className="text-sm font-medium text-green-900">{profileData.data.resumeFileName}</p></div></div>
                    <span className="text-xs text-green-600 bg-green-100 px-2 py-1 rounded">Will be used</span>
                  </div>
                )}
                <div className={clsx("relative border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors", cvFile ? "border-primary bg-primary/5" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50")} onClick={() => document.getElementById("cv-upload")?.click()}>
                  <input id="cv-upload" type="file" accept=".pdf,.doc,.docx" onChange={handleCvFileChange} className="hidden" />
                  {cvFile ? <div className="flex items-center justify-center gap-3"><FileText className="w-5 h-5 text-primary" /><div className="text-left"><p className="text-sm font-medium text-primary">{cvFileName}</p><p className="text-xs text-slate-500">Click to change</p></div><button type="button" onClick={(e) => { e.stopPropagation(); setCvFile(null); setCvFileName(""); }} className="ml-2 p-1 hover:bg-slate-100 rounded"><X className="w-4 h-4 text-slate-400" /></button></div> : <div><Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" /><p className="text-sm text-slate-600">{profileData.data.resumeFileName ? "Or upload a different CV for this role" : "Upload your CV (PDF, DOC, DOCX)"}</p><p className="text-xs text-slate-400 mt-1">Max 10MB</p></div>}
                </div>
                <p className="text-xs text-slate-500 mt-2 flex items-center gap-1"><Zap className="w-3 h-3" />{profileData.data.resumeFileName ? "Upload a tailored CV or use your profile resume above" : "We'll extract your experience and skills from your CV"}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Cover Letter <span className="text-slate-400 font-normal">(Optional)</span></label>
                <textarea value={coverLetter} onChange={(e) => setCoverLetter(e.target.value)} rows={5} placeholder="Tell us why you're interested in this role..." className="w-full px-4 py-3 rounded-lg border border-slate-200 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none transition-all" />
              </div>
            </div>
            <div className="p-6 border-t border-slate-100 flex gap-3">
              <button type="button" onClick={() => setShowApplyModal(false)} disabled={isSubmitting} className="flex-1 py-3 border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50">Cancel</button>
              <button onClick={handleSubmitApplication} disabled={isSubmitting} className="flex-1 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                {isSubmitting ? <><Loader2 className="w-5 h-5 animate-spin" />Submitting...</> : <><Send className="w-5 h-5" />Submit Application</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </PortalLayout>
  );
}
