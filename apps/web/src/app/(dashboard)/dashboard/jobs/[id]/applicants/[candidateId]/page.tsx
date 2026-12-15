"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import useSWR, { mutate as globalMutate } from "swr";
import { clsx } from "clsx";
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  Check,
  ChevronDown,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Trash2,
  UserX,
} from "lucide-react";
import { useUser } from "@/contexts/UserContext";
import { canApproveJobs } from "@/lib/job-approval-roles";
import { useToast } from "@/contexts/ToastContext";
import { formatSource } from "@/lib/source-label";
import { screeningEmailNote } from "@/lib/application-source";
import { getInitials } from "@/lib/shared-utils";
import { RejectDialog } from "@/components/applications/RejectDialog";
import { ScheduleInterviewDialog } from "@/components/interviews/ScheduleInterviewDialog";
import { PendingTimesCard } from "@/components/interviews/PendingTimesCard";

import SendEmailModal from "./SendEmailModal";
import RescheduleInterviewModal from "./RescheduleInterviewModal";
import AttachmentUploadModal from "./AttachmentUploadModal";
import { OfferCard } from "./OfferCard";
import { AiMatchCard } from "./AiMatchCard";
import { ApplicantProfile, MAX_FILES } from "./ApplicantProfile";
import { ApplicantEmails } from "./ApplicantEmails";
import { ApplicantInterviews } from "./ApplicantInterviews";
import { ApplicantActivity, ApplicantNotes } from "./ApplicantNotes";

import { LinkedInButton } from "@/components/ui/LinkedInButton";
import { FileTypeIcon, fileTypeLabel } from "@/components/files/FileTypeIcon";
import { FeedbackPanel } from "@/components/interviews/FeedbackPanel";
import EditCandidateModal from "@/components/modals/EditCandidateModal";
import type { LucideIcon } from "lucide-react";
import type { ApplicationData, CommunicationItem, Interview } from "./types";
import { PIPELINE_STAGES, formatFullDate, formatFullDateTime, getAttachmentUrl, getResumeDownloadUrl, getStageIndex } from "./types";

type Tab = "profile" | "emails" | "interviews" | "notes" | "history";

const OPEN_STATUSES = ["NEW", "SCREENING", "INTERVIEW", "OFFER"];
const COPIED_RESET_MS = 1500;
const REFRESH_MS = 30_000;

const CLOSED_TEXT: Record<string, string> = {
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrew",
  HIRED_ELSEWHERE: "Hired for another job",
  HIRED: "Hired",
};

interface ApplicantResponse {
  success: boolean;
  data: ApplicationData;
}

export default function ApplicantPage() {
  const params = useParams();
  const jobId = params.id as string;
  const candidateId = params.candidateId as string;
  const { user } = useUser();
  const toast = useToast();

  const [tab, setTab] = useState<Tab>("profile");
  const [moving, setMoving] = useState(false);
  const [confirmStage, setConfirmStage] = useState<"HIRED" | null>(null);
  const [showReject, setShowReject] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [showEmail, setShowEmail] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [reschedule, setReschedule] = useState<Interview | null>(null);
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [copied, setCopied] = useState<"email" | "phone" | null>(null);
  const [deletingFile, setDeletingFile] = useState<string | null>(null);
  const [sendingRejection, setSendingRejection] = useState(false);

  const [comms, setComms] = useState<CommunicationItem[]>([]);
  const [repliesNeedReconnect, setRepliesNeedReconnect] = useState(false);
  const [commsLoading, setCommsLoading] = useState(false);
  const [mailboxConnected, setMailboxConnected] = useState(false);

  const { data, error, isLoading, mutate } = useSWR<ApplicantResponse>(`/api/jobs/${jobId}/applicants/${candidateId}`, {
    revalidateOnFocus: false,
    refreshInterval: REFRESH_MS,
  });
  const application = data?.success ? data.data : null;

  const loadComms = useCallback(async () => {
    if (!application?.id) return;
    setCommsLoading(true);
    try {
      const res = await fetch(`/api/applications/${application.id}/communication`);
      const body = await res.json();
      if (body.success) {
        setComms(body.data.communications || []);
        setMailboxConnected(!!body.data.microsoftConnected);
        setRepliesNeedReconnect(!!body.data.repliesNeedReconnect);
      }
    } finally {
      setCommsLoading(false);
    }
  }, [application?.id]);

  useEffect(() => {
    loadComms();
  }, [loadComms]);

  // Older links open the reject dialog with ?action=reject
  const handledRejectLink = useRef(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);

  // Close the Actions menu on an outside click or Escape
  useEffect(() => {
    if (!actionsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (actionsRef.current && !actionsRef.current.contains(e.target as Node)) setActionsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setActionsOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [actionsOpen]);
  useEffect(() => {
    if (handledRejectLink.current || !application) return;
    handledRejectLink.current = true;
    if (new URLSearchParams(window.location.search).get("action") === "reject" && OPEN_STATUSES.includes(application.status)) {
      setShowReject(true);
    }
  }, [application]);

  // After a hire, offer to close the job so it stops taking applications
  const [askCloseJob, setAskCloseJob] = useState(false);
  const [closingJob, setClosingJob] = useState(false);

  // Closing a job is for hiring managers and admins; a recruiter asks them instead
  const canCloseJob = !!user && canApproveJobs(user.role);
  const remindToCloseJob = async () => {
    if (!application) return;
    setClosingJob(true);
    try {
      const res = await fetch(`/api/jobs/${application.job.id}/close-reminder`, { method: "POST" });
      const body: { success: boolean; error?: string } = await res.json();
      if (!res.ok || !body.success) throw new Error(body.error || "Couldn't send the reminder");
      toast.success("Reminder sent to your hiring managers and admins");
      setAskCloseJob(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the reminder");
    } finally {
      setClosingJob(false);
    }
  };

  const closeJob = async () => {
    if (!application) return;
    setClosingJob(true);
    try {
      const res = await fetch(`/api/jobs/${application.job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "ARCHIVED" }),
      });
      if (!res.ok) throw new Error();
      toast.success(`${application.job.title} is closed`);
      setAskCloseJob(false);
      await mutate();
    } catch {
      toast.error("Couldn't close the job. You can close it from the job page.");
    } finally {
      setClosingJob(false);
    }
  };

  const moveTo = async (status: string) => {
    if (!application) return;
    setMoving(true);
    setConfirmStage(null);
    const label = PIPELINE_STAGES.find((s) => s.key === status)?.label ?? status;
    try {
      const res = await fetch(`/api/applications/${application.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const body: { success: boolean; error?: string; screeningEmail?: string } = await res.json();
      if (!res.ok || !body.success) throw new Error(body.error || "Couldn't move them");

      const firstName = application.candidate.fullName.split(" ")[0];
      toast.success(
        status === "HIRED" ? `${application.candidate.fullName} is hired` : `Moved to ${label}.${screeningEmailNote(body.screeningEmail, firstName)}`
      );
      await mutate();
      if (status === "HIRED" && application.job.status === "ACTIVE") setAskCloseJob(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't move them");
    } finally {
      setMoving(false);
    }
  };

  const reopen = () => moveTo("SCREENING");

  const sendRejectionEmail = async () => {
    if (!application) return;
    setSendingRejection(true);
    try {
      const res = await fetch(`/api/applications/${application.id}/rejection-email`, { method: "POST" });
      const body: { success: boolean; error?: string } = await res.json();
      if (!body.success) throw new Error(body.error || "Couldn't send the email");
      toast.success(`Email sent to ${firstNameOf(application)}`);
      await mutate();
      loadComms();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the email");
    } finally {
      setSendingRejection(false);
    }
  };

  const deleteFile = async (attachmentId: string) => {
    if (!application) return;
    setDeletingFile(attachmentId);
    try {
      const res = await fetch(`/api/applications/${application.id}/attachments?attachmentId=${attachmentId}`, { method: "DELETE" });
      const body: { success: boolean; error?: string } = await res.json();
      if (!body.success) throw new Error(body.error || "Couldn't delete the file");
      toast.success("File deleted");
      await mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't delete the file");
    } finally {
      setDeletingFile(null);
    }
  };

  const copyText = async (text: string, which: "email" | "phone") => {
    await navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied(null), COPIED_RESET_MS);
  };

  if (isLoading && !application) return <ApplicantSkeleton />;

  if (error || !application) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
        <h1 className="text-[20px] font-semibold text-ink">We couldn&apos;t find this applicant</h1>
        <p className="mt-2 text-[14.5px] text-ink-muted">They may have been removed, or the link is wrong.</p>
        <Link href={`/dashboard/jobs/${jobId}`} className="btn btn-dark mt-6">
          Back to the job
        </Link>
      </div>
    );
  }

  const { candidate, job, notes, linkedApplications, activities } = application;
  const status = application.status;
  const isOpen = OPEN_STATUSES.includes(status);
  const stageIndex = getStageIndex(status);
  // One stage at a time: forward with the main button, or one step back to undo
  const next = isOpen ? PIPELINE_STAGES[stageIndex + 1] : undefined;
  const hasResume = !!(candidate.resumeUrl || candidate.resumeDocumentId);
  // Extra documents the candidate sent with easy apply (the CV is shown on its own line)
  const sentDocuments = (application.documents ?? []).filter((d) => d.documentType !== "CV");
  const fileCount = (hasResume ? 1 : 0) + sentDocuments.length + (application.attachments?.length ?? 0);
  const firstName = firstNameOf(application);
  const awaitingReply = comms.filter((c) => c.awaitingReply).length;
  const otherApps = (linkedApplications ?? []).filter((l) => l.jobId !== jobId);
  const closedAt = status === "REJECTED" ? application.rejectedAtStage : status === "WITHDRAWN" ? application.withdrawnAtStage : null;
  const closedIndex = closedAt ? getStageIndex(closedAt) : -1;

  const onNext = () => {
    if (!next) return;
    if (next.key === "INTERVIEW") {
      // Moving to Interview means setting one up: the invite is the email they get
      setShowSchedule(true);
    } else if (next.key === "HIRED") {
      setConfirmStage("HIRED");
    } else {
      moveTo(next.key);
    }
  };

  const tabs: { key: Tab; label: string; count?: number; dot?: boolean }[] = [
    { key: "profile", label: "Overview" },
    { key: "emails", label: "Emails", count: comms.length || application.emailLogs?.length || 0, dot: awaitingReply > 0 },
    { key: "interviews", label: "Interviews", count: application.interviews.length },
    { key: "notes", label: "Notes", count: notes.length },
    { key: "history", label: "History" },
  ];

  return (
    <div className="w-full max-w-[1320px] px-4 pb-16 pt-6 sm:px-8">
      <Link href={`/dashboard/jobs/${jobId}`} className="inline-flex items-center gap-1.5 text-[13.5px] text-ink-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {job.title}
      </Link>

      {/* Header */}
      <header className="mt-4 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-ink text-[18px] font-semibold text-white">
            {getInitials(candidate.fullName)}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-ink">{candidate.fullName}</h1>
              <button
                type="button"
                onClick={() => setShowEdit(true)}
                aria-label="Edit their details"
                title="Edit their details"
                className="btn btn-ghost btn-sm btn-icon"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[15px] text-ink-muted">
              {[candidate.currentTitle, candidate.currentCompany].filter(Boolean).join(" at ") || "No current role listed"}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] text-ink-muted">
              <button type="button" onClick={() => copyText(candidate.email, "email")} className="inline-flex items-center gap-1.5 hover:text-ink" title="Copy email">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" /> {candidate.email}
                {copied === "email" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3 w-3 opacity-60" aria-hidden="true" />}
              </button>
              {candidate.phone && (
                <button type="button" onClick={() => copyText(candidate.phone ?? "", "phone")} className="inline-flex items-center gap-1.5 hover:text-ink" title="Copy phone number">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" /> {candidate.phone}
                  {copied === "phone" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3 w-3 opacity-60" aria-hidden="true" />}
                </button>
              )}
              {candidate.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {candidate.location}
                </span>
              )}
              <span>
                {candidate.addedBy ? `Added by ${candidate.addedBy.fullName}` : `Applied via ${formatSource(application.source)}`} on{" "}
                {formatFullDate(application.appliedAt)}
              </span>
            </div>
          </div>
        </div>

        {/* LinkedIn, and everything you can do with them in one menu */}
        <div className="flex shrink-0 items-center gap-2">
          <LinkedInButton url={candidate.linkedinUrl} />
          {isOpen && (
            <div className="relative" ref={actionsRef}>
              <button
                type="button"
                onClick={() => setActionsOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={actionsOpen}
                disabled={moving}
                className="btn btn-dark"
              >
                {moving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Actions
                <ChevronDown className={clsx("h-4 w-4 transition-transform", actionsOpen && "rotate-180")} aria-hidden="true" />
              </button>
              {actionsOpen && (
                <div role="menu" className="absolute right-0 top-full z-30 mt-1.5 w-64 rounded-xl border border-line bg-white p-1 shadow-card">
                  {next && (
                    <MenuItem
                      icon={next.key === "HIRED" ? Check : ArrowRight}
                      label={next.action}
                      strong
                      onSelect={() => {
                        setActionsOpen(false);
                        onNext();
                      }}
                    />
                  )}
                  <MenuItem
                    icon={CalendarPlus}
                    label="Schedule interview"
                    onSelect={() => {
                      setActionsOpen(false);
                      setShowSchedule(true);
                    }}
                  />
                  <div className="my-1 border-t border-line" />
                  <MenuItem
                    icon={UserX}
                    label="Reject"
                    danger
                    onSelect={() => {
                      setActionsOpen(false);
                      setShowReject(true);
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Where they are */}
      <section aria-label="Stage" className="mt-6 rounded-2xl border border-line bg-white p-4 sm:p-5">
        <ol className="grid grid-cols-5 gap-1.5">
          {PIPELINE_STAGES.map((s, i) => {
            const reached = isOpen || status === "HIRED" ? i <= stageIndex : i < closedIndex;
            const isCurrent = (isOpen || status === "HIRED") && i === stageIndex;
            const stoppedHere = !isOpen && status !== "HIRED" && i === closedIndex;
            return (
              <li key={s.key} className="flex min-w-0 flex-col gap-2">
                <span
                  className={clsx(
                    "h-1.5 rounded-full",
                    stoppedHere ? "bg-primary" : reached ? (status === "HIRED" ? "bg-emerald-500" : "bg-ink") : "bg-line"
                  )}
                />
                <span
                  className={clsx(
                    "truncate text-[11.5px] sm:text-[12.5px]",
                    isCurrent || stoppedHere ? "font-semibold text-ink" : reached ? "text-ink-muted" : "text-ink-soft"
                  )}
                >
                  {s.label}
                  {isCurrent && isOpen && <span className="ml-1.5 hidden font-normal text-ink-muted sm:inline">· now</span>}
                  {stoppedHere && <span className="ml-1.5 hidden font-normal text-primary sm:inline">· {CLOSED_TEXT[status]?.toLowerCase()}</span>}
                </span>
              </li>
            );
          })}
        </ol>

        {status === "REJECTED" && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface px-4 py-3">
            <div className="text-[13.5px]">
              <p className="font-medium text-ink">
                Rejected{application.rejectedAt ? ` on ${formatFullDate(application.rejectedAt)}` : ""}
                {application.rejectedReason ? ` · ${application.rejectedReason}` : ""}
              </p>
              <p className="text-ink-muted">
                {application.rejectionEmailSentAt
                  ? `${firstName} was emailed on ${formatFullDateTime(application.rejectionEmailSentAt)}.`
                  : `${firstName} hasn't been told yet.`}
              </p>
            </div>
            <div className="flex gap-2">
              {!application.rejectionEmailSentAt && (
                <button
                  type="button"
                  onClick={sendRejectionEmail}
                  disabled={sendingRejection}
                  className="btn btn-dark"
                >
                  {sendingRejection ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" aria-hidden="true" />} Email {firstName}
                </button>
              )}
              <button
                type="button"
                onClick={reopen}
                disabled={moving}
                className="btn btn-secondary"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reopen
              </button>
            </div>
          </div>
        )}
        {status === "WITHDRAWN" && (
          <p className="mt-4 rounded-xl bg-surface px-4 py-3 text-[13.5px] text-ink">
            {firstName} withdrew{application.withdrawnAt ? ` on ${formatFullDate(application.withdrawnAt)}` : ""}.
            {application.withdrawnReason && <span className="text-ink-muted"> They said: “{application.withdrawnReason}”</span>}
          </p>
        )}
        {status === "HIRED_ELSEWHERE" && (
          <p className="mt-4 rounded-xl bg-surface px-4 py-3 text-[13.5px] text-ink">{firstName} was hired for another job, so this application was closed.</p>
        )}
        {status === "HIRED" && (
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-[13.5px] font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {firstName} was hired for this job.
          </p>
        )}
      </section>

      {/* Sections, as pills like the candidates list filters */}
      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Applicant sections">
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={clsx("btn h-9 gap-2 rounded-[10px]", active ? "btn-dark" : "btn-secondary")}
            >
              {t.label}
              {!!t.count && <span className={clsx("font-mono text-[12px]", active ? "text-white/70" : "text-ink-muted")}>{t.count}</span>}
              {t.dot && <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-label="Needs a reply" />}
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div key={tab} className="motion-tab flex min-w-0 flex-col gap-4">
          {tab === "profile" && (
            <ApplicantProfile application={application} hasResume={hasResume} canAddFiles={isOpen || status === "HIRED"} />
          )}
          {tab === "emails" && (
            <ApplicantEmails
              applicationId={application.id}
              candidateName={candidate.fullName}
              items={comms}
              loading={commsLoading}
              canReply={mailboxConnected}
              repliesNeedReconnect={repliesNeedReconnect}
              onCompose={() => setShowEmail(true)}
              onSent={() => {
                loadComms();
                mutate();
              }}
            />
          )}
          {tab === "interviews" && (
            <PendingTimesCard
              applicationId={application.id}
              candidateName={candidate.fullName}
              canSendInvite={mailboxConnected}
              onInviteSent={() => mutate()}
            />
          )}
          {tab === "interviews" && (
            <ApplicantInterviews
              interviews={application.interviews}
              candidateName={candidate.fullName}
              canSchedule={isOpen}
              onSchedule={() => setShowSchedule(true)}
              onReschedule={setReschedule}
              onChanged={() => mutate()}
            />
          )}
          {tab === "interviews" && application.interviews.length > 0 && (
            <FeedbackPanel applicationId={application.id} candidateName={candidate.fullName} />
          )}
          {tab === "notes" && <ApplicantNotes applicationId={application.id} notes={notes} canWrite onAdded={() => mutate()} />}
          {tab === "history" && <ApplicantActivity activities={activities} />}
        </div>

        {/* Side column */}
        <aside className="flex flex-col gap-4">
          <AiMatchCard applicationId={application.id} />
          <OfferCard
            applicationId={application.id}
            applicationStatus={status}
            candidateName={candidate.fullName}
            canEdit={!!user}
            onStageChanged={() => mutate()}
          />

          <SideCard
            title="Files"
            meta={`${fileCount} of ${MAX_FILES}`}
            action={
              (isOpen || status === "HIRED") && fileCount < MAX_FILES ? (
                <button type="button" onClick={() => setShowUpload(true)} className="inline-flex items-center gap-1 text-[13px] font-medium text-ink hover:underline">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add
                </button>
              ) : null
            }
          >
            {fileCount === 0 ? (
              <p className="text-[13.5px] text-ink-muted">No files yet.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {hasResume && (
                  <FileLine name={candidate.resumeFileName || "CV"} meta="CV" href={getResumeDownloadUrl(candidate)} download={candidate.resumeFileName || "cv"} />
                )}
                {sentDocuments.map((d) => (
                  <FileLine
                    key={d.id}
                    name={d.fileName}
                    meta="Sent with application"
                    viewHref={`/api/files/${encodeURIComponent(d.id)}?view=true`}
                    href={`/api/files/${encodeURIComponent(d.id)}?download=true`}
                    download={d.fileName}
                  />
                ))}
                {application.attachments?.map((a) => (
                  <FileLine
                    key={a.id}
                    name={a.displayName}
                    meta="Added by your team"
                    viewHref={getAttachmentUrl(a, "view")}
                    href={getAttachmentUrl(a, "download")}
                    download={a.fileName}
                    deleting={deletingFile === a.id}
                    onDelete={isOpen || status === "HIRED" ? () => deleteFile(a.id) : undefined}
                  />
                ))}
              </ul>
            )}
          </SideCard>

          {otherApps.length > 0 && (
            <SideCard title="Other jobs they applied for" meta={String(otherApps.length)}>
              <ul className="flex flex-col gap-1">
                {otherApps.map((l) => (
                  <li key={l.id}>
                    <Link
                      href={`/dashboard/jobs/${l.jobId}/applicants/${candidate.id}`}
                      className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-surface"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-medium text-ink">{l.jobTitle}</span>
                        <span className="block truncate text-[12.5px] text-ink-muted">Applied {formatFullDate(l.appliedAt)}</span>
                      </span>
                      <span className="whitespace-nowrap rounded-full bg-surface px-2 py-0.5 text-[12px] text-ink-muted">{stageName(l.applicationStatus)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </SideCard>
          )}

        </aside>
      </div>

      {/* Dialogs */}
      {askCloseJob && application && canCloseJob && (
        <Dialog title={`Close ${application.job.title}?`} onClose={() => setAskCloseJob(false)}>
          <p className="text-[14px] text-ink-muted">
            {application.candidate.fullName.split(" ")[0]} is hired. Close the job so it comes off the careers site and stops taking
            applications? Anyone still in the pipeline stays where they are.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={() => setAskCloseJob(false)} className="btn btn-secondary">
              Keep it open
            </button>
            <button type="button" onClick={closeJob} disabled={closingJob} className="btn btn-dark">
              {closingJob ? "Closing..." : "Close job"}
            </button>
          </div>
        </Dialog>
      )}
      {askCloseJob && application && !canCloseJob && (
        <Dialog title={`Ask to close ${application.job.title}?`} onClose={() => setAskCloseJob(false)}>
          <p className="text-[14px] text-ink-muted">
            {application.candidate.fullName.split(" ")[0]} is hired. Hiring managers and admins decide whether the job closes. Send them
            a reminder to close it so it comes off the careers site?
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={() => setAskCloseJob(false)} className="btn btn-secondary">
              Not now
            </button>
            <button type="button" onClick={remindToCloseJob} disabled={closingJob} className="btn btn-dark">
              {closingJob ? "Sending..." : "Send reminder"}
            </button>
          </div>
        </Dialog>
      )}

      {confirmStage === "HIRED" && (
        <Dialog title={`Hire ${candidate.fullName}?`} onClose={() => setConfirmStage(null)}>
          <p className="text-[14px] text-ink-muted">
            They&apos;ll be marked as hired for {job.title}. Any other jobs they&apos;re still in will close as &quot;Hired for another job&quot;.
          </p>
          <DialogButtons onCancel={() => setConfirmStage(null)} confirmLabel="Hire" tone="success" onConfirm={() => moveTo("HIRED")} />
        </Dialog>
      )}


      {showReject && (
        <RejectDialog
          applicationId={application.id}
          candidateName={candidate.fullName}
          currentStatus={status}
          canEmail={!!candidate.email}
          onClose={() => setShowReject(false)}
          onDone={async () => {
            await mutate();
            loadComms();
          }}
        />
      )}

      {showEdit && (
        <EditCandidateModal
          candidate={{
            id: candidate.id,
            fullName: candidate.fullName,
            email: candidate.email,
            phone: candidate.phone,
            location: candidate.location,
            currentTitle: candidate.currentTitle,
            linkedinUrl: candidate.linkedinUrl,
          }}
          onClose={() => setShowEdit(false)}
          onSaved={() => mutate()}
        />
      )}

      {showUpload && (
        <AttachmentUploadModal
          applicationId={application.id}
          onClose={() => setShowUpload(false)}
          onSuccess={async () => {
            await mutate();
          }}
        />
      )}

      {showEmail && (
        <SendEmailModal
          applicationId={application.id}
          candidateName={candidate.fullName}
          candidateEmail={candidate.email}
          jobTitle={job.title}
          onClose={() => setShowEmail(false)}
          onSuccess={() => {
            setShowEmail(false);
            mutate();
            loadComms();
          }}
          isSending={isSendingEmail}
          setIsSending={setIsSendingEmail}
          application={application}
          currentUser={user}
        />
      )}

      {showSchedule && (
        <ScheduleInterviewDialog
          applicationId={application.id}
          candidateName={candidate.fullName}
          jobTitle={job.title}
          canOfferTimes={status !== "OFFER"}
          onClose={() => setShowSchedule(false)}
          onDone={async () => {
            setShowSchedule(false);
            setTab("interviews");
            await Promise.all([mutate(), globalMutate(`/api/applications/${application.id}/interview-proposals`)]);
          }}
        />
      )}

      {reschedule && (
        <RescheduleInterviewModal
          interview={reschedule}
          candidateName={candidate.fullName}
          jobTitle={job.title}
          onClose={() => setReschedule(null)}
          onSuccess={() => {
            setReschedule(null);
            mutate();
          }}
          isRescheduling={isRescheduling}
          setIsRescheduling={setIsRescheduling}
        />
      )}
    </div>
  );
}

function firstNameOf(app: ApplicationData): string {
  return app.candidate.fullName.split(" ")[0] || app.candidate.fullName;
}

function stageName(status: string): string {
  return PIPELINE_STAGES.find((s) => s.key === status)?.label ?? CLOSED_TEXT[status] ?? status;
}

function SideCard({ title, meta, action, children }: { title: string; meta?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-semibold text-ink">
          {title}
          {meta && <span className="ml-1.5 font-normal text-ink-soft">{meta}</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function FileLine({
  name,
  meta,
  viewHref,
  href,
  download,
  deleting,
  onDelete,
}: {
  name: string;
  /** What the file is, shown under its name, e.g. "CV" */
  meta?: string;
  /** Opens the file in a new tab to read it */
  viewHref?: string;
  href: string;
  download: string;
  deleting?: boolean;
  onDelete?: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <li className={clsx("-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface", deleting && "opacity-50")}>
      <FileTypeIcon fileName={download || name} />
      <span className="min-w-0 flex-1">
        {viewHref ? (
          <a href={viewHref} target="_blank" rel="noopener noreferrer" className="block truncate text-[13.5px] font-medium text-ink hover:underline">
            {name}
          </a>
        ) : (
          <span className="block truncate text-[13.5px] font-medium text-ink">{name}</span>
        )}
        <span className="block text-[12px] text-ink-muted">{[fileTypeLabel(download || name), meta].filter(Boolean).join(" · ")}</span>
      </span>
      {confirm ? (
        <span className="flex items-center gap-1">
          <button type="button" onClick={() => setConfirm(false)} className="btn btn-ghost btn-sm">
            Keep
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirm(false);
              onDelete?.();
            }}
            className="btn btn-destructive btn-sm"
          >
            Delete
          </button>
        </span>
      ) : (
        <>
          <a href={href} download={download} aria-label={`Download ${name}`} className="btn btn-ghost btn-sm btn-icon">
            <Download className="h-3.5 w-3.5" />
          </a>
          {onDelete && (
            <button
              type="button"
              onClick={() => setConfirm(true)}
              disabled={deleting}
              aria-label={`Delete ${name}`}
              className="btn btn-danger btn-sm btn-icon"
            >
              {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            </button>
          )}
        </>
      )}
    </li>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-modal">
        <h2 className="mb-1.5 text-[18px] font-semibold text-ink">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function DialogButtons({
  onCancel,
  onConfirm,
  confirmLabel,
  tone = "primary",
}: {
  onCancel: () => void;
  onConfirm: () => void;
  confirmLabel: string;
  tone?: "primary" | "success";
}) {
  return (
    <div className="mt-6 flex justify-end gap-2">
      <button type="button" onClick={onCancel} className="btn btn-secondary">
        Cancel
      </button>
      <button
        type="button"
        onClick={onConfirm}
        className={clsx(
          "btn",
          tone === "success" ? "btn-success" : "btn-dark"
        )}
      >
        {confirmLabel}
      </button>
    </div>
  );
}

function ApplicantSkeleton() {
  return (
    <div className="w-full max-w-[1320px] animate-pulse px-4 pt-6 sm:px-8" aria-busy="true" aria-label="Loading">
      <div className="h-4 w-40 rounded bg-line" />
      <div className="mt-5 flex items-center gap-4">
        <div className="h-14 w-14 rounded-full bg-line" />
        <div className="flex flex-col gap-2">
          <div className="h-6 w-56 rounded bg-line" />
          <div className="h-4 w-72 rounded bg-line" />
        </div>
      </div>
      <div className="mt-6 h-20 rounded-2xl bg-line/60" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="h-[480px] rounded-2xl bg-line/60" />
        <div className="flex flex-col gap-4">
          <div className="h-40 rounded-2xl bg-line/60" />
          <div className="h-32 rounded-2xl bg-line/60" />
        </div>
      </div>
    </div>
  );
}

function MenuItem({
  icon: Icon,
  label,
  onSelect,
  strong,
  danger,
}: {
  icon: LucideIcon;
  label: string;
  onSelect: () => void;
  strong?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      role="menuitem"
      type="button"
      onClick={onSelect}
      className={clsx(
        "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[14px]",
        danger ? "text-primary hover:bg-red-50" : "text-ink hover:bg-surface",
        strong && "font-medium"
      )}
    >
      <Icon className={clsx("h-4 w-4", danger ? "text-primary" : "text-ink-muted")} aria-hidden="true" />
      {label}
    </button>
  );
}
