"use client";

import { useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import useSWR, { useSWRConfig } from "swr";
import { ArrowLeft, Loader2, ChevronDown } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { useUser } from "@/contexts/UserContext";

interface Comment {
  id: string;
  content: string;
  actionType: string;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
    role: string;
  };
}

interface ApprovalRequest {
  id: string;
  status: string;
  createdAt: string;
  channels: string[];
  job: {
    id: string;
    title: string;
    department: string | null;
    location: string | null;
    employmentType: string;
    description: string | null;
    requirements: string[];
    requiredSkills: string[];
    preferredSkills: string[];
    benefits: string[];
    salaryMin: number | null;
    salaryMax: number | null;
    salaryCurrency: string | null;
    status: string;
    visibility: string;
    createdAt: string;
  };
  requestedBy: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl: string | null;
    role: string;
  };
  comments: Comment[];
}

interface ApprovalsResponse {
  success: boolean;
  data: ApprovalRequest[];
}

export default function ApprovalsPage() {
  const { mutate } = useSWRConfig();
  const toast = useToast();
  const { canApproveJobs } = useUser();
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const { data, isLoading } = useSWR<ApprovalsResponse>("/api/jobs/approvals", { refreshInterval: 30000 });
  const approvals = data?.success ? data.data : [];
  // Approvers only act on requests that are waiting for them
  const waiting = approvals.filter((a) => a.status === "PENDING" || a.status === "REVISION_SUBMITTED");
  const sentBack = approvals.filter((a) => a.status === "MORE_INFO_REQUESTED");

  const act = async (approval: ApprovalRequest, action: "approve" | "request_info") => {
    const note = notes[approval.id]?.trim();
    if (action === "request_info" && !note) {
      toast.error("Add a note so the recruiter knows what to change.");
      return;
    }
    setBusy(`${approval.id}:${action}`);
    try {
      const res = await fetch(`/api/jobs/${approval.job.id}/approval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, comment: note || undefined }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      toast.success(
        action === "approve" ? `"${approval.job.title}" is approved and live` : `Sent "${approval.job.title}" back with your note`
      );
      setNotes((n) => ({ ...n, [approval.id]: "" }));
      mutate("/api/jobs/approvals");
      mutate((key: unknown) => typeof key === "string" && key.startsWith("/api/jobs"), undefined, { revalidate: true });
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const formatDate = (value: string) =>
    new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const lastNote = (a: ApprovalRequest) => [...a.comments].sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];

  const renderCard = (approval: ApprovalRequest, mode: "review" | "sent-back" | "mine") => {
    const open = openId === approval.id;
    const note = lastNote(approval);
    const meta = [approval.job.department, approval.job.location].filter(Boolean).join(" · ");
    return (
      <li key={approval.id} className="rounded-2xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <Link href={`/dashboard/jobs/${approval.job.id}`} className="text-[16px] font-semibold text-ink hover:underline">
              {approval.job.title}
            </Link>
            <span className="text-[13px] text-ink-muted">
              {meta && `${meta} · `}
              {approval.requestedBy.fullName}, {formatDate(approval.createdAt)}
            </span>
          </div>
          <span
            className={clsx(
              "rounded-full px-2.5 py-0.5 text-[12.5px] font-medium",
              approval.status === "MORE_INFO_REQUESTED" ? "bg-amber-50 text-amber-800" : "bg-surface text-ink-muted"
            )}
          >
            {approval.status === "MORE_INFO_REQUESTED"
              ? "Sent back for changes"
              : approval.status === "REVISION_SUBMITTED"
                ? "Changed and resubmitted"
                : "Waiting for review"}
          </span>
        </div>

        {note && (
          <p className="mt-3 rounded-lg bg-surface px-3 py-2 text-[13.5px] text-ink">
            <span className="font-medium">{note.user.fullName}:</span> {note.content}
          </p>
        )}

        <button
          type="button"
          onClick={() => setOpenId(open ? null : approval.id)}
          aria-expanded={open}
          className="mt-3 inline-flex items-center gap-1 text-[13.5px] font-medium text-ink-muted hover:text-ink"
        >
          {open ? "Hide the job ad" : "Read the job ad"}
          <ChevronDown className={clsx("h-4 w-4 transition-transform", open && "rotate-180")} />
        </button>
        {open && (
          <div className="mt-3 whitespace-pre-line rounded-xl border border-line p-4 text-[14px] leading-relaxed text-ink">
            {approval.job.description || "No description."}
            {approval.job.requiredSkills.length > 0 && (
              <p className="mt-3 text-[13px] text-ink-muted">Skills: {approval.job.requiredSkills.join(", ")}</p>
            )}
          </div>
        )}

        {mode === "review" && (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-start">
            <label className="sr-only" htmlFor={`note-${approval.id}`}>
              Note for the recruiter
            </label>
            <input
              id={`note-${approval.id}`}
              value={notes[approval.id] ?? ""}
              onChange={(e) => setNotes((n) => ({ ...n, [approval.id]: e.target.value }))}
              placeholder="Note for the recruiter (needed to send back)"
              className="h-10 flex-1 rounded-lg border border-line px-3 text-[14px] focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!!busy}
                onClick={() => act(approval, "request_info")}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-4 text-[14px] font-medium text-ink hover:bg-surface disabled:opacity-50"
              >
                {busy === `${approval.id}:request_info` && <Loader2 className="h-4 w-4 animate-spin" />}
                Send back
              </button>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => act(approval, "approve")}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-[14px] font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
              >
                {busy === `${approval.id}:approve` && <Loader2 className="h-4 w-4 animate-spin" />}
                Approve and publish
              </button>
            </div>
          </div>
        )}

        {mode === "mine" && approval.status === "MORE_INFO_REQUESTED" && (
          <Link
            href={`/dashboard/jobs/${approval.job.id}/edit`}
            className="mt-4 inline-flex h-10 items-center rounded-lg bg-ink px-4 text-[14px] font-semibold text-white hover:bg-ink/85"
          >
            Make changes and resubmit
          </Link>
        )}
      </li>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-col gap-6 px-4 py-7 sm:px-8 lg:pb-12">
      <Link href="/dashboard/jobs" className="inline-flex items-center gap-1.5 text-[14px] text-ink-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Jobs
      </Link>
      <section className="flex flex-col gap-1.5">
        <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.03em] text-ink">
          {canApproveJobs ? "Approvals" : "My submissions"}
        </h1>
        <p className="text-[15px] text-ink-muted">
          {canApproveJobs
            ? "Jobs recruiters want to publish. Approve to put them live, or send them back with a note."
            : "Jobs you've asked to publish, and any that were sent back to you."}
        </p>
      </section>

      {isLoading ? (
        <div className="h-40 animate-pulse rounded-2xl border border-line bg-white" />
      ) : approvals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
          <h2 className="text-[17px] font-semibold text-ink">All caught up</h2>
          <p className="mt-1 text-[14.5px] text-ink-muted">Nothing is waiting for approval.</p>
        </div>
      ) : canApproveJobs ? (
        <>
          <ul className="flex flex-col gap-4">{waiting.map((a) => renderCard(a, "review"))}</ul>
          {waiting.length === 0 && <p className="text-[14.5px] text-ink-muted">Nothing is waiting for you right now.</p>}
          {sentBack.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-[15px] font-semibold text-ink-muted">Sent back, waiting on the recruiter</h2>
              <ul className="flex flex-col gap-4">{sentBack.map((a) => renderCard(a, "sent-back"))}</ul>
            </section>
          )}
        </>
      ) : (
        <ul className="flex flex-col gap-4">{approvals.map((a) => renderCard(a, "mine"))}</ul>
      )}
    </div>
  );
}
