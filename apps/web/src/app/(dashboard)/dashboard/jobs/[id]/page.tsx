"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { clsx } from "clsx";
import useSWR from "swr";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  Link2,
  Pencil,
  UserPlus,
  Users,
} from "lucide-react";
import { JobDetailSkeleton } from "@/components/ui/Skeleton";
import AddExistingCandidateModal from "@/components/modals/AddExistingCandidateModal";
import { useToast } from "@/contexts/ToastContext";
import { PipelineBoard } from "./PipelineBoard";
import { JobDetailsTab } from "./JobDetailsTab";
import { JobInterviewsTab } from "./JobInterviewsTab";
import { formatJobDate as formatDate, formatSalary } from "./job-types";
import type { JobData } from "./job-types";

type Tab = "pipeline" | "details" | "interviews";

interface JobResponse {
  success: boolean;
  data: JobData;
  error?: string;
}

interface ApprovalResponse {
  success: boolean;
  data: {
    status: string;
    createdAt: string;
    requestedBy?: { fullName: string } | null;
  } | null;
}

// What each job status means, in plain words
const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Open", hint: "Taking applications", dot: "bg-emerald-500" },
  { value: "PAUSED", label: "On hold", hint: "Hidden, keeps applicants", dot: "bg-amber-500" },
  { value: "ARCHIVED", label: "Closed", hint: "No longer hiring", dot: "bg-ink-soft" },
] as const;

const VISIBILITY_OPTIONS = [
  { value: "PUBLIC", label: "Public", hint: "Listed on the careers site" },
  { value: "INTERNAL", label: "Internal", hint: "Only people with the link" },
  { value: "PRIVATE", label: "Private", hint: "Not shown anywhere" },
] as const;

const COPIED_RESET_MS = 2000;

function statusInfo(status: string) {
  if (status === "DRAFT") return { label: "Draft", hint: "Not published yet", dot: "bg-ink-soft" };
  return STATUS_OPTIONS.find((s) => s.value === status) ?? { label: status, hint: "", dot: "bg-ink-soft" };
}

/** A small menu anchored to a button; closes on outside click or Escape. */
function Menu({
  label,
  children,
  disabled,
}: {
  label: React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[13px] font-medium text-ink transition-colors hover:bg-surface disabled:cursor-default disabled:hover:bg-white"
      >
        {label}
        {!disabled && <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />}
      </button>
      {open && (
        <div className="absolute left-0 top-full z-30 mt-1.5 w-60 overflow-hidden rounded-xl border border-line bg-white p-1 shadow-modal">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

function MenuOption({
  selected,
  onClick,
  title,
  hint,
  dot,
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  hint: string;
  dot?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface",
        selected && "bg-surface"
      )}
    >
      {dot && <span className={clsx("mt-1.5 h-2 w-2 shrink-0 rounded-full", dot)} />}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{title}</span>
        <span className="block text-xs text-ink-muted">{hint}</span>
      </span>
      {selected && <Check className="mt-0.5 h-4 w-4 text-ink" />}
    </button>
  );
}

export default function JobPage() {
  const params = useParams();
  const jobId = params?.id as string;
  const toast = useToast();

  const [tab, setTabState] = useState<Tab>("pipeline");
  // Keep the open tab in the URL (?tab=details) so it survives refresh and can be shared
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("tab");
    if (fromUrl === "details" || fromUrl === "interviews") setTabState(fromUrl);
  }, []);
  const setTab = (next: Tab) => {
    setTabState(next);
    const url = new URL(window.location.href);
    if (next === "pipeline") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url.toString());
  };
  const [showAddCandidate, setShowAddCandidate] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data: jobData, mutate } = useSWR<JobResponse>(jobId ? `/api/jobs/${jobId}` : null);
  const { data: approvalData } = useSWR<ApprovalResponse>(jobId ? `/api/jobs/${jobId}/approval` : null);
  const { data: interviewsData } = useSWR<{ success: boolean; data: unknown[] }>(
    jobId ? `/api/jobs/${jobId}/interviews` : null
  );

  const job = jobData?.success ? jobData.data : null;
  const approval = approvalData?.success ? approvalData.data : null;
  const awaitingApproval = approval?.status === "PENDING" || approval?.status === "REVISION_SUBMITTED";
  const interviewCount = interviewsData?.success ? interviewsData.data.length : undefined;

  const careersUrl = `${process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001"}/jobs/${jobId}`;

  const update = async (body: Record<string, string>, success: string) => {
    const res = await fetch(`/api/jobs/${jobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      toast.success(success);
      mutate();
    } else {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      toast.error(data.error || "That didn't save. Try again.");
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(careersUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_RESET_MS);
    } catch {
      toast.error("Couldn't copy the link");
    }
  };

  if (!jobData) return <JobDetailSkeleton />;

  if (!job) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
        <Users className="h-10 w-10 text-ink-soft" />
        <h2 className="text-lg font-semibold text-ink">Job not found</h2>
        <p className="text-sm text-ink-muted">{jobData.error || "It may have been deleted."}</p>
        <Link href="/dashboard/jobs" className="mt-2 rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white">
          Back to jobs
        </Link>
      </div>
    );
  }

  const status = statusInfo(job.status);
  const visibility = VISIBILITY_OPTIONS.find((v) => v.value === (job.visibility || "PRIVATE")) ?? VISIBILITY_OPTIONS[2];
  const salary = formatSalary(job.salaryMin, job.salaryMax);
  const isLive = job.status === "ACTIVE" && job.visibility !== "PRIVATE";
  const activeCount = job.applications.filter((a) =>
    ["NEW", "SCREENING", "INTERVIEW", "OFFER"].includes(a.status)
  ).length;

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "pipeline", label: "Pipeline", count: activeCount },
    { key: "details", label: "Details" },
    { key: "interviews", label: "Interviews", count: interviewCount },
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] pb-24">
      {awaitingApproval && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 sm:px-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-amber-900">
            <Clock className="h-4 w-4" />
            <span className="font-medium">Waiting for approval.</span>
            <span>
              Sent by {approval?.requestedBy?.fullName || "a recruiter"} on {formatDate(approval!.createdAt)}. Editing is
              paused until it&apos;s approved or sent back.
            </span>
            <Link href="/dashboard/jobs/approvals" className="font-medium underline underline-offset-2">
              Open approvals
            </Link>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="border-b border-line bg-white px-4 pt-6 sm:px-8">
        <Link
          href="/dashboard/jobs"
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Jobs
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.025em] text-ink">{job.title}</h1>
            <p className="mt-1.5 text-sm text-ink-muted">
              {[job.department, job.location, salary, `Posted ${formatDate(job.publishedAt || job.createdAt)}`]
                .filter(Boolean)
                .join("  ·  ")}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Menu
                disabled={awaitingApproval || job.status === "DRAFT"}
                label={
                  <>
                    <span className={clsx("h-2 w-2 rounded-full", status.dot)} />
                    {status.label}
                  </>
                }
              >
                {(close) =>
                  STATUS_OPTIONS.map((s) => (
                    <MenuOption
                      key={s.value}
                      selected={job.status === s.value}
                      title={s.label}
                      hint={s.hint}
                      dot={s.dot}
                      onClick={() => {
                        close();
                        if (s.value !== job.status) update({ status: s.value }, `Job is now ${s.label.toLowerCase()}`);
                      }}
                    />
                  ))
                }
              </Menu>
              <Menu disabled={awaitingApproval} label={visibility.label}>
                {(close) =>
                  VISIBILITY_OPTIONS.map((v) => (
                    <MenuOption
                      key={v.value}
                      selected={visibility.value === v.value}
                      title={v.label}
                      hint={v.hint}
                      onClick={() => {
                        close();
                        if (v.value !== visibility.value) update({ visibility: v.value }, `Visibility set to ${v.label.toLowerCase()}`);
                      }}
                    />
                  ))
                }
              </Menu>
              {isLive && (
                <a
                  href={careersUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-[13px] font-medium text-ink-muted transition-colors hover:text-ink"
                >
                  See it on the careers site
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!awaitingApproval && (
              <Link
                href={`/dashboard/jobs/${jobId}/edit`}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-3.5 text-sm font-medium text-ink transition-colors hover:bg-surface"
              >
                <Pencil className="h-4 w-4" />
                Edit job
              </Link>
            )}
            {isLive && (
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-3.5 text-sm font-medium text-ink transition-colors hover:bg-surface"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Link2 className="h-4 w-4" />}
                {copied ? "Link copied" : "Copy job link"}
              </button>
            )}
            {job.status === "ACTIVE" && !awaitingApproval && (
              <button
                type="button"
                onClick={() => setShowAddCandidate(true)}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
              >
                <UserPlus className="h-4 w-4" />
                Add candidate
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-6 flex gap-7" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={clsx(
                "-mb-px flex items-center gap-2 border-b-2 pb-3 text-sm font-medium transition-colors",
                tab === t.key ? "border-ink text-ink" : "border-transparent text-ink-muted hover:text-ink"
              )}
            >
              {t.label}
              {t.count !== undefined && (
                <span
                  className={clsx(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    tab === t.key ? "bg-ink text-white" : "bg-surface text-ink-muted"
                  )}
                >
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-6 sm:px-8">
        {tab === "pipeline" && <PipelineBoard jobId={jobId} applications={job.applications} onChanged={() => mutate()} />}
        {tab === "details" && <JobDetailsTab job={job} careersUrl={isLive ? careersUrl : null} />}
        {tab === "interviews" && <JobInterviewsTab jobId={jobId} />}
      </div>

      <AddExistingCandidateModal
        isOpen={showAddCandidate}
        onClose={() => setShowAddCandidate(false)}
        onSuccess={() => mutate()}
        jobId={jobId}
        existingCandidateIds={job.applications.map((a) => a.candidate.id)}
      />
    </div>
  );
}
