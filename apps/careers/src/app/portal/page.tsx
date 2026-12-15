"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import { Building2, Loader2, Search, Mail, X, Video, MapPin, Phone, ArrowUpRight, Check, CalendarPlus } from "lucide-react";
import { clsx } from "clsx";
import { PortalLayout } from "@/components/PortalLayout";
import { PickTimeCards } from "@/components/portal/PickTimeCard";
import { OfferPanel } from "@/components/portal/OfferPanel";
import { useDialog } from "@/hooks/useDialog";
import { WITHDRAWAL_REASONS } from "@/lib/withdrawal-reasons";

import type { PortalOffer } from "@/components/portal/OfferPanel";

interface Interview {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  type: string;
  status: string;
  meetingUrl?: string;
  location?: string;
}

interface Application {
  id: string;
  status: string;
  appliedAt: string;
  withdrawnAtStage?: string;
  job: {
    id: string;
    title: string;
    location: string;
    employmentType: string;
    company: { id: string; name: string; logoUrl?: string };
  };
  interviews?: Interview[];
  offer?: PortalOffer | null;
}

interface UserData {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  avatarUrl?: string;
  isEmailVerified: boolean;
  applications: Application[];
}

type Tab = "open" | "closed" | "interviews";

// Statuses that mean the application is finished
const CLOSED_STATUSES = ["REJECTED", "WITHDRAWN", "HIRED", "HIRED_ELSEWHERE"];

// The four steps a candidate sees. HIRED counts as all steps done.
const STAGES = [
  { key: "NEW", label: "Applied" },
  { key: "SCREENING", label: "Review" },
  { key: "INTERVIEW", label: "Interview" },
  { key: "OFFER", label: "Offer" },
] as const;

const STAGE_INDEX: Record<string, number> = { NEW: 0, SCREENING: 1, INTERVIEW: 2, OFFER: 3, HIRED: 4 };

const STATUS_LABELS: Record<string, string> = {
  NEW: "Application received",
  SCREENING: "In review",
  INTERVIEW: "Interviewing",
  OFFER: "Offer made",
  HIRED: "Hired",
  REJECTED: "Not selected",
  WITHDRAWN: "Withdrawn",
  HIRED_ELSEWHERE: "Position filled",
};

const EMPLOYMENT_TYPES: Record<string, string> = {
  FULL_TIME: "Full time",
  PART_TIME: "Part time",
  CONTRACT: "Contract",
  INTERNSHIP: "Internship",
  REMOTE: "Remote",
};

const INTERVIEW_TYPES: Record<string, string> = {
  PHONE_SCREEN: "Phone call",
  VIDEO: "Video call",
  ONSITE: "On site",
  PANEL: "Panel",
  TECHNICAL: "Technical",
};


const MS_PER_DAY = 24 * 60 * 60 * 1000;

function appliedLabel(date: string) {
  const days = Math.floor((Date.now() - new Date(date).getTime()) / MS_PER_DAY);
  if (days <= 0) return "Applied today";
  if (days === 1) return "Applied yesterday";
  if (days < 7) return `Applied ${days} days ago`;
  return `Applied ${new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
}

function formatInterviewDate(date: string) {
  return new Date(date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function formatInterviewTime(date: string) {
  return new Date(date).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function statusLabel(app: Application) {
  if (app.status === "WITHDRAWN" && app.withdrawnAtStage) {
    const stage = STAGES.find((s) => s.key === app.withdrawnAtStage);
    return `Withdrawn at ${stage ? stage.label.toLowerCase() : "review"}`;
  }
  return STATUS_LABELS[app.status] ?? app.status;
}

// Thin four-step progress bar with labels
function StageProgress({ app }: { app: Application }) {
  const closedEarly = app.status === "REJECTED" || app.status === "HIRED_ELSEWHERE" || app.status === "WITHDRAWN";
  const reached =
    app.status === "WITHDRAWN" && app.withdrawnAtStage
      ? STAGE_INDEX[app.withdrawnAtStage] ?? 0
      : STAGE_INDEX[app.status] ?? 0;

  return (
    <ol className="grid w-full grid-cols-4 gap-1.5" aria-label="Application progress">
      {STAGES.map((stage, i) => {
        const done = i < reached || app.status === "HIRED";
        const current = i === reached && app.status !== "HIRED";
        return (
          <li key={stage.key} className="flex flex-col gap-1.5">
            <span
              className={clsx(
                "h-1 rounded-full",
                closedEarly
                  ? i <= reached ? "bg-ink-soft/50" : "bg-line"
                  : done ? "bg-ink" : current ? "bg-primary" : "bg-line"
              )}
            />
            <span
              className={clsx(
                "flex items-center gap-1 text-[12px]",
                current && !closedEarly ? "font-medium text-ink" : done ? "text-ink-muted" : "text-ink-soft"
              )}
            >
              {done && <Check className="h-3 w-3" aria-hidden="true" />}
              {stage.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function CompanyTile({ name, logoUrl }: { name: string; logoUrl?: string }) {
  return (
    <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
      {logoUrl ? (
        <img src={logoUrl} alt={name} className="h-7 w-7 object-contain" />
      ) : (
        <Building2 className="h-5 w-5 text-ink-soft" aria-hidden="true" />
      )}
    </div>
  );
}

function InterviewIcon({ type }: { type: string }) {
  const Icon = type === "PHONE_SCREEN" ? Phone : type === "ONSITE" ? MapPin : Video;
  return <Icon className="h-4 w-4" aria-hidden="true" />;
}

function DashboardSkeleton() {
  return (
    <PortalLayout>
      <div className="mx-auto w-full max-w-content px-5 py-10 sm:px-8 lg:px-12">
        <div className="h-4 w-32 animate-pulse rounded bg-line" />
        <div className="mt-3 h-10 w-80 animate-pulse rounded bg-line" />
        <div className="mt-8 h-9 w-72 animate-pulse rounded-xl bg-line" />
        <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-white">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-4 border-b border-line p-5 last:border-0">
              <div className="h-11 w-11 animate-pulse rounded-xl bg-line" />
              <div className="flex-1">
                <div className="h-4 w-56 animate-pulse rounded bg-line" />
                <div className="mt-2 h-3.5 w-40 animate-pulse rounded bg-line" />
              </div>
              <div className="hidden h-6 w-64 animate-pulse rounded bg-line md:block" />
            </div>
          ))}
        </div>
      </div>
    </PortalLayout>
  );
}

export default function PortalDashboardClient() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("open");
  const [resendingEmail, setResendingEmail] = useState(false);
  const [emailResendMessage, setEmailResendMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [withdrawApp, setWithdrawApp] = useState<Application | null>(null);
  const [withdrawReason, setWithdrawReason] = useState("");
  const [withdrawReasonDetail, setWithdrawReasonDetail] = useState("");
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState("");
  // Set when arriving from a "pick a time" notification
  const [bookId, setBookId] = useState<string | null>(null);
  useEffect(() => {
    setBookId(new URLSearchParams(window.location.search).get("book"));
  }, []);

  const { data, isLoading, error, mutate } = useSWR<{ success: boolean; data: UserData }>("/api/portal/auth/me", {
    revalidateOnFocus: false,
    dedupingInterval: 30000,
    keepPreviousData: true,
  });

  useEffect(() => {
    if (error) router.push("/portal/login");
  }, [error, router]);

  const handleResendVerification = async () => {
    setResendingEmail(true);
    setEmailResendMessage(null);
    try {
      const response = await fetch("/api/portal/auth/resend-verification", { method: "POST" });
      const result = await response.json();
      setEmailResendMessage(
        result.success
          ? { type: "success", text: "Verification email sent. Check your inbox." }
          : { type: "error", text: result.error || "We couldn't send the email. Please try again." }
      );
    } catch {
      setEmailResendMessage({ type: "error", text: "We couldn't send the email. Please try again." });
    } finally {
      setResendingEmail(false);
    }
  };

  const openWithdraw = (app: Application) => {
    setWithdrawApp(app);
    setWithdrawReason("");
    setWithdrawReasonDetail("");
    setWithdrawError("");
  };

  const closeWithdraw = () => setWithdrawApp(null);
  const withdrawDialogRef = useDialog(closeWithdraw, { open: !!withdrawApp, focusField: false });

  const handleWithdraw = async () => {
    if (!withdrawApp || !withdrawReason) return;
    if (withdrawReason === "Other" && !withdrawReasonDetail.trim()) {
      setWithdrawError("Please add a short reason.");
      return;
    }

    setIsWithdrawing(true);
    setWithdrawError("");
    try {
      const response = await fetch(`/api/portal/applications/${withdrawApp.id}/withdraw`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: withdrawReason,
          reasonDetail: withdrawReason === "Other" ? withdrawReasonDetail.trim() : undefined,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "We couldn't withdraw this application.");
      mutate();
      closeWithdraw();
    } catch (err) {
      setWithdrawError(err instanceof Error ? err.message : "We couldn't withdraw this application.");
    } finally {
      setIsWithdrawing(false);
    }
  };

  if (isLoading) return <DashboardSkeleton />;
  if (!data?.data) return null;

  const user = data.data;
  const applications = user.applications || [];
  const openApps = applications.filter((a) => !CLOSED_STATUSES.includes(a.status));
  const closedApps = applications.filter((a) => CLOSED_STATUSES.includes(a.status));

  const now = Date.now();
  const allInterviews = applications.flatMap((app) => (app.interviews || []).map((iv) => ({ ...iv, app })));
  // Still to come: booked and not yet started
  const interviews = allInterviews
    .filter((iv) => iv.status === "SCHEDULED" && new Date(iv.scheduledAt).getTime() >= now)
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
  // Already held, newest first
  const pastInterviews = allInterviews
    .filter((iv) => !interviews.includes(iv))
    .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());
  const interviewCount = interviews.length + pastInterviews.length;
  const nextInterview = interviews[0];

  const list = tab === "open" ? openApps : closedApps;
  const hiredApps = applications.filter((a) => a.status === "HIRED");

  const summary = [
    `${openApps.length} in progress`,
    interviews.length > 0 ? `${interviews.length} upcoming ${interviews.length === 1 ? "interview" : "interviews"}` : null,
    closedApps.length > 0 ? `${closedApps.length} closed` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <PortalLayout>
      <div className="mx-auto w-full max-w-content px-5 py-10 sm:px-8 lg:px-12">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-3">My applications</p>
            <h1 className="text-[32px] font-semibold leading-[1.05] tracking-tightest text-ink sm:text-[40px]">
              Welcome back, {user.fullName.split(" ")[0]}.
            </h1>
            {applications.length > 0 && <p className="mt-2 text-[15px] text-ink-muted">{summary}</p>}
          </div>
          <Link href="/portal/jobs" className="btn-primary">
            <Search className="h-4 w-4" aria-hidden="true" />
            Find jobs
          </Link>
        </div>

        {/* Email verification */}
        {!user.isEmailVerified && (
          <div className="mt-6 flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-white p-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-50">
              <Mail className="h-4 w-4 text-amber-700" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-medium text-ink">Verify your email</p>
              <p className="text-[14px] text-ink-muted">We send status updates and interview invites to {user.email}.</p>
              {emailResendMessage && (
                <p
                  role="status"
                  className={clsx("mt-1 text-[13px]", emailResendMessage.type === "success" ? "text-emerald-700" : "text-red-700")}
                >
                  {emailResendMessage.text}
                </p>
              )}
            </div>
            <button onClick={handleResendVerification} disabled={resendingEmail} className="btn-secondary btn-sm">
              {resendingEmail && <Loader2 className="h-4 w-4 animate-spin" />}
              {resendingEmail ? "Sending…" : "Resend email"}
            </button>
          </div>
        )}

        {/* Hired: the best news gets its own place at the top */}
        {hiredApps.map((app) => (
          <div key={app.id} className="mt-6 flex items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-emerald-600">
              <Check className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-emerald-900">You&apos;re hired as {app.job.title}</p>
              <p className="text-[14px] text-emerald-800">
                Congratulations from the {app.job.company.name} team. They&apos;ll be in touch about your first day.
              </p>
            </div>
          </div>
        ))}

        {/* Times offered by a recruiter */}
        <PickTimeCards highlightId={bookId} onBooked={() => mutate()} />

        {/* Next interview */}
        {nextInterview && (
          <div className="mt-8 flex flex-wrap items-center gap-5 rounded-2xl bg-ink p-5 text-white sm:p-6">
            <div className="flex h-14 w-14 flex-shrink-0 flex-col items-center justify-center rounded-xl bg-white/10">
              <span className="text-[11px] uppercase tracking-wide text-[#c6c6cd]">
                {new Date(nextInterview.scheduledAt).toLocaleDateString("en-GB", { month: "short" })}
              </span>
              <span className="text-[20px] font-semibold leading-none">{new Date(nextInterview.scheduledAt).getDate()}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-[#9a9aa3]">Next interview</p>
              <p className="truncate text-[17px] font-semibold">{nextInterview.app.job.title}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[14px] text-[#c6c6cd]">
                <InterviewIcon type={nextInterview.type} />
                {formatInterviewDate(nextInterview.scheduledAt)}, {formatInterviewTime(nextInterview.scheduledAt)} ·{" "}
                {nextInterview.durationMinutes} min · {INTERVIEW_TYPES[nextInterview.type] ?? nextInterview.type}
              </p>
            </div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <a
                href={`/api/portal/interviews/${nextInterview.id}/calendar`}
                download
                className="btn-glass btn-sm"
                aria-label="Add this interview to your calendar"
              >
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                Add to calendar
              </a>
              {nextInterview.meetingUrl && (
                <a href={nextInterview.meetingUrl} target="_blank" rel="noopener noreferrer" className="btn-glass btn-sm">
                  Join call
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        )}

        {/* No applications yet */}
        {applications.length === 0 && (
          <div className="mt-8 rounded-2xl border border-line bg-white px-6 py-14 text-center">
            <h2 className="text-[18px] font-semibold text-ink">No applications yet</h2>
            <p className="mx-auto mt-2 max-w-md text-[15px] text-ink-muted">
              When you apply for a role, you&apos;ll be able to follow its progress here.
            </p>
            <Link href="/portal/jobs" className="btn-primary mt-6">
              Browse open roles
            </Link>
          </div>
        )}

        {applications.length > 0 && (
          <>
            <div className="mt-8 flex items-center justify-between gap-4">
              <div className="segmented" role="tablist" aria-label="Applications">
                {(
                  [
                    ["open", `In progress (${openApps.length})`],
                    ["closed", `Closed (${closedApps.length})`],
                    ["interviews", `Interviews (${interviewCount})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    role="tab"
                    aria-selected={tab === key}
                    onClick={() => setTab(key)}
                    className="segmented-item"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-white">
              {tab === "interviews" ? (
                interviewCount === 0 ? (
                  <p className="px-6 py-12 text-center text-[15px] text-ink-muted">
                    No interviews yet. When the hiring team books one, it will show here.
                  </p>
                ) : (
                  <ul className="divide-y divide-line">
                    {interviews.map((iv) => (
                      <li key={iv.id} className="flex flex-wrap items-center gap-4 p-5">
                        <div className="w-28 flex-shrink-0">
                          <p className="text-[14px] font-medium text-ink">{formatInterviewDate(iv.scheduledAt)}</p>
                          <p className="text-[13px] text-ink-muted">{formatInterviewTime(iv.scheduledAt)}</p>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2">
                            <span className="truncate text-[15px] font-medium text-ink">{iv.app.job.title}</span>
                            <span className="rounded-full bg-ink px-2 py-0.5 text-[11.5px] font-medium text-white">Upcoming</span>
                          </p>
                          <p className="flex items-center gap-1.5 text-[13px] text-ink-muted">
                            <InterviewIcon type={iv.type} />
                            {INTERVIEW_TYPES[iv.type] ?? iv.type} · {iv.durationMinutes} min
                            {iv.location ? ` · ${iv.location}` : ""}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <a
                            href={`/api/portal/interviews/${iv.id}/calendar`}
                            download
                            className="btn-ghost btn-sm"
                            aria-label={`Add the ${iv.app.job.title} interview to your calendar`}
                          >
                            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                            Add to calendar
                          </a>
                          {iv.meetingUrl && (
                            <a href={iv.meetingUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm">
                              Join call
                            </a>
                          )}
                        </div>
                      </li>
                    ))}
                    {pastInterviews.map((iv) => (
                      <li key={iv.id} className="flex flex-wrap items-center gap-4 p-5">
                        <div className="w-28 flex-shrink-0">
                          <p className="text-[14px] font-medium text-ink-muted">{formatInterviewDate(iv.scheduledAt)}</p>
                          <p className="text-[13px] text-ink-soft">{formatInterviewTime(iv.scheduledAt)}</p>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2">
                            <span className="truncate text-[15px] font-medium text-ink">{iv.app.job.title}</span>
                            {iv.status === "COMPLETED" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[11.5px] font-medium text-green-700">
                                <Check className="h-3 w-3" aria-hidden="true" />
                                Done
                              </span>
                            ) : (
                              <span className="rounded-full bg-surface px-2 py-0.5 text-[11.5px] font-medium text-ink-muted">Past</span>
                            )}
                          </p>
                          <p className="flex items-center gap-1.5 text-[13px] text-ink-muted">
                            <InterviewIcon type={iv.type} />
                            {INTERVIEW_TYPES[iv.type] ?? iv.type} · {iv.durationMinutes} min
                            {iv.location ? ` · ${iv.location}` : ""}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )
              ) : list.length === 0 ? (
                <p className="px-6 py-12 text-center text-[15px] text-ink-muted">
                  {tab === "open"
                    ? hiredApps.length > 0
                      ? "Nothing else in progress. Your hire is under Closed."
                      : "Nothing in progress right now."
                    : "No closed applications."}
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {list.map((app) => {
                    const upcoming = (app.interviews || []).find((iv) => iv.status === "SCHEDULED" && new Date(iv.scheduledAt).getTime() >= now);
                    return (
                      <li
                        key={app.id}
                        className="group relative grid gap-4 p-5 transition-colors hover:bg-surface/70 md:grid-cols-[minmax(0,1fr)_300px_auto] md:items-center md:gap-8"
                      >
                        <div className="flex min-w-0 items-center gap-4">
                          <CompanyTile name={app.job.company.name} logoUrl={app.job.company.logoUrl} />
                          <div className="min-w-0">
                            {/* The link's ::after covers the whole row, so the full card opens the job. */}
                            <Link
                              href={`/portal/jobs/${app.job.id}`}
                              className="block truncate text-[15px] font-semibold text-ink after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] group-hover:underline"
                            >
                              {app.job.title}
                            </Link>
                            <p className="truncate text-[13px] text-ink-muted">
                              {[app.job.location, EMPLOYMENT_TYPES[app.job.employmentType] ?? app.job.employmentType, appliedLabel(app.appliedAt)]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2">
                          <p className="text-[13px] font-medium text-ink">
                            {statusLabel(app)}
                            {upcoming && (
                              <span className="font-normal text-ink-muted">
                                {" "}· Interview {formatInterviewDate(upcoming.scheduledAt)}, {formatInterviewTime(upcoming.scheduledAt)}
                              </span>
                            )}
                          </p>
                          <StageProgress app={app} />
                        </div>

                        <div className="relative z-10 -ml-4 flex md:ml-0 md:justify-end">
                          {tab === "open" && app.offer?.status !== "ACCEPTED" && (
                            <button onClick={() => openWithdraw(app)} className="btn-ghost btn-sm">
                              Withdraw
                            </button>
                          )}
                        </div>

                        {app.status === "OFFER" && app.offer && (
                          <OfferPanel applicationId={app.id} jobTitle={app.job.title} offer={app.offer} onAnswered={() => mutate()} />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </div>

      {/* Withdraw dialog */}
      {withdrawApp && (
        <div ref={withdrawDialogRef} className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="withdraw-title">
          <div className="fixed inset-0 bg-black/40" onClick={closeWithdraw} />
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="relative w-full max-w-md rounded-2xl bg-white shadow-xl">
              <div className="flex items-start justify-between gap-4 p-6 pb-4">
                <div>
                  <h2 id="withdraw-title" className="text-[18px] font-semibold text-ink">Withdraw application?</h2>
                  <p className="mt-1 text-[14px] text-ink-muted">
                    {withdrawApp.job.title}. The hiring team will be told, and you can&apos;t undo this.
                  </p>
                </div>
                <button onClick={closeWithdraw} aria-label="Close" className="btn-ghost btn-sm w-9 px-0">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <fieldset className="px-6">
                <legend className="mb-2 text-[14px] font-medium text-ink">Reason</legend>
                <div className="flex flex-col gap-1">
                  {WITHDRAWAL_REASONS.map((reason) => (
                    <label
                      key={reason}
                      className={clsx(
                        "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-[14px] transition-colors",
                        withdrawReason === reason ? "bg-black/[0.05] text-ink" : "text-ink-muted hover:bg-black/[0.03]"
                      )}
                    >
                      <input
                        type="radio"
                        name="withdrawReason"
                        value={reason}
                        checked={withdrawReason === reason}
                        onChange={(e) => {
                          setWithdrawReason(e.target.value);
                          setWithdrawError("");
                        }}
                        className="h-4 w-4 accent-ink"
                      />
                      {reason}
                    </label>
                  ))}
                </div>

                {withdrawReason === "Other" && (
                  <textarea
                    value={withdrawReasonDetail}
                    onChange={(e) => {
                      setWithdrawReasonDetail(e.target.value);
                      setWithdrawError("");
                    }}
                    aria-label="Reason details"
                    placeholder="Tell us briefly why"
                    rows={3}
                    className="mt-2 w-full resize-none rounded-[10px] border border-[#c6c6cd] px-3.5 py-2.5 text-[14px] text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10"
                  />
                )}

                {withdrawError && (
                  <p role="alert" className="mt-2 text-[13px] text-red-700">{withdrawError}</p>
                )}
              </fieldset>

              <div className="mt-6 flex justify-end gap-2 border-t border-line p-4">
                <button onClick={closeWithdraw} className="btn-secondary btn-sm">Keep application</button>
                <button
                  onClick={handleWithdraw}
                  disabled={!withdrawReason || (withdrawReason === "Other" && !withdrawReasonDetail.trim()) || isWithdrawing}
                  className="btn-danger btn-sm"
                >
                  {isWithdrawing && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isWithdrawing ? "Withdrawing…" : "Withdraw"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </PortalLayout>
  );
}
