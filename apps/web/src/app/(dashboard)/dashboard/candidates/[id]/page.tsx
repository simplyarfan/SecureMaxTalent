"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { clsx } from "clsx";
import useSWR from "swr";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import EditCandidateModal from "@/components/modals/EditCandidateModal";
import { CandidateDetailSkeleton } from "@/components/ui/Skeleton";
import { LinkedInButton } from "@/components/ui/LinkedInButton";
import { DocumentViewer } from "@/components/DocumentViewer";
import { FeedbackPanel } from "@/components/interviews/FeedbackPanel";
import { getInitials } from "@/lib/shared-utils";
import { useToast } from "@/contexts/ToastContext";
import { ATTACHMENT_ACCEPT, attachmentError } from "@/lib/attachment-types";
import TimelineTab from "./TimelineTab";
import { getFileDownloadUrl } from "./types";

import type { CandidateResponse, CommunitiesResponse, TagsResponse } from "./types";

type Tab = "overview" | "applications" | "interviews" | "notes" | "history";

const MAX_FILES = 5;
const COPIED_RESET_MS = 1500;

// How each pipeline stage reads in the small pill next to an application
const STAGE_PILLS: Record<string, { label: string; className: string }> = {
  NEW: { label: "New", className: "bg-surface text-ink" },
  SCREENING: { label: "Screening", className: "bg-surface text-ink" },
  INTERVIEW: { label: "Interview", className: "bg-surface text-ink" },
  OFFER: { label: "Offer", className: "bg-amber-50 text-amber-700" },
  HIRED: { label: "Hired", className: "bg-emerald-50 text-emerald-700" },
  REJECTED: { label: "Rejected", className: "bg-red-50 text-red-700" },
  WITHDRAWN: { label: "Withdrew", className: "bg-surface text-ink-muted" },
  HIRED_ELSEWHERE: { label: "Hired elsewhere", className: "bg-surface text-ink-muted" },
};

// The open stages, in order, for the small progress line on each application
const PROGRESS_STAGES = ["NEW", "SCREENING", "INTERVIEW", "OFFER", "HIRED"];

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function CandidateDetailPage() {
  const toast = useToast();
  const params = useParams();
  const candidateId = params.id as string;

  const [tab, setTab] = useState<Tab>("overview");
  const [showEdit, setShowEdit] = useState(false);
  const [copied, setCopied] = useState(false);
  const [newNote, setNewNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingFile, setDeletingFile] = useState<string | null>(null);
  const [busyTag, setBusyTag] = useState<string | null>(null);
  const [busyPool, setBusyPool] = useState<string | null>(null);
  const [openPicker, setOpenPicker] = useState<"tags" | "pools" | null>(null);

  const { data: candidateData, mutate } = useSWR<CandidateResponse>(
    candidateId ? `/api/candidates/${candidateId}` : null,
    { dedupingInterval: 2000 }
  );
  const { data: communitiesData } = useSWR<CommunitiesResponse>("/api/communities", {
    revalidateOnFocus: false,
    dedupingInterval: 30000,
  });
  const { data: tagsData } = useSWR<TagsResponse>(candidateId ? `/api/candidates/${candidateId}/tags` : null, {
    revalidateOnFocus: false,
    dedupingInterval: 30000,
  });

  const candidate = candidateData?.success ? candidateData.data : null;
  const error = candidateData && !candidateData.success ? candidateData.error : null;
  const allPools = communitiesData?.success ? communitiesData.data : [];
  const allTags = tagsData?.success ? tagsData.data : [];

  const copyEmail = async (email: string) => {
    await navigator.clipboard.writeText(email);
    setCopied(true);
    setTimeout(() => setCopied(false), COPIED_RESET_MS);
  };

  const addToPool = async (communityId: string) => {
    setBusyPool(communityId);
    try {
      const res = await fetch(`/api/communities/${communityId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId }),
      });
      const data = await res.json();
      if (data.success) {
        await mutate();
        setOpenPicker(null);
      } else {
        toast.error(data.error || "Couldn't add to the talent pool");
      }
    } catch (err) {
      console.error("Error adding to talent pool:", err);
      toast.error("Couldn't add to the talent pool");
    } finally {
      setBusyPool(null);
    }
  };

  const removeFromPool = async (communityId: string) => {
    setBusyPool(communityId);
    try {
      const res = await fetch(`/api/communities/${communityId}/members?candidateId=${candidateId}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) await mutate();
      else toast.error(data.error || "Couldn't remove from the talent pool");
    } catch (err) {
      console.error("Error removing from talent pool:", err);
      toast.error("Couldn't remove from the talent pool");
    } finally {
      setBusyPool(null);
    }
  };

  const addTag = async (tagId: string) => {
    setBusyTag(tagId);
    try {
      const res = await fetch(`/api/candidates/${candidateId}/tags`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tagId }),
      });
      const data = await res.json();
      if (data.success) {
        await mutate();
        setOpenPicker(null);
      } else {
        toast.error(data.error || "Couldn't add the tag");
      }
    } catch (err) {
      console.error("Error adding tag:", err);
      toast.error("Couldn't add the tag");
    } finally {
      setBusyTag(null);
    }
  };

  const removeTag = async (tagId: string) => {
    setBusyTag(tagId);
    try {
      const res = await fetch(`/api/candidates/${candidateId}/tags?tagId=${tagId}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) await mutate();
      else toast.error(data.error || "Couldn't remove the tag");
    } catch (err) {
      console.error("Error removing tag:", err);
      toast.error("Couldn't remove the tag");
    } finally {
      setBusyTag(null);
    }
  };

  const uploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !candidate) return;
    const problem = attachmentError(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/candidates/${candidateId}/attachments`, { method: "POST", body: formData });
      const data = await res.json();
      if (data.success) {
        await mutate();
        toast.success("File added");
      } else {
        toast.error(data.error || "Couldn't upload the file");
      }
    } catch (err) {
      console.error("Error uploading attachment:", err);
      toast.error("Couldn't upload the file");
    } finally {
      setUploading(false);
    }
  };

  const deleteFile = async (attachmentId: string) => {
    setDeletingFile(attachmentId);
    try {
      const res = await fetch(`/api/candidates/${candidateId}/attachments?attachmentId=${attachmentId}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) await mutate();
      else toast.error(data.error || "Couldn't delete the file");
    } catch (err) {
      console.error("Error deleting attachment:", err);
      toast.error("Couldn't delete the file");
    } finally {
      setDeletingFile(null);
    }
  };

  const addNote = async () => {
    const primaryApp = candidate?.applications[0];
    if (!newNote.trim() || !primaryApp) return;
    setAddingNote(true);
    try {
      const res = await fetch(`/api/applications/${primaryApp.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newNote.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setNewNote("");
        await mutate();
      } else {
        toast.error(data.error || "Couldn't add the note");
      }
    } catch (err) {
      console.error("Error adding note:", err);
      toast.error("Couldn't add the note");
    } finally {
      setAddingNote(false);
    }
  };

  if (!candidateData) return <CandidateDetailSkeleton />;

  if (error || !candidate) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
        <h1 className="text-[20px] font-semibold text-ink">We couldn&apos;t find this candidate</h1>
        <p className="mt-2 text-[14.5px] text-ink-muted">They may have been removed, or the link is wrong.</p>
        <Link href="/dashboard/candidates" className="btn btn-secondary mt-6">
          Back to candidates
        </Link>
      </div>
    );
  }

  const hasCv = !!(candidate.resumeUrl || candidate.resumeStoragePath);
  const fileCount = candidate.attachments.length + (candidate.resumeUrl ? 1 : 0);
  const interviewCount = candidate.applications.reduce((sum, app) => sum + app.interviews.length, 0);
  const notes = candidate.applications
    .flatMap((app) => app.notes.map((note) => ({ ...note, jobTitle: app.job.title })))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const taggedIds = new Set(candidate.tags.map((t) => t.id));
  const pooledIds = new Set(candidate.communities.map((c) => c.id));

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "overview", label: "Overview" },
    { key: "applications", label: "Applications", count: candidate.applications.length },
    { key: "interviews", label: "Interviews", count: interviewCount },
    { key: "notes", label: "Notes", count: notes.length },
    { key: "history", label: "History" },
  ];

  return (
    <div className="mx-auto w-full max-w-[1320px] px-5 pb-16 pt-6 sm:px-8">
      <Link href="/dashboard/candidates" className="inline-flex items-center gap-1.5 text-[13.5px] text-ink-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Candidates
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
              <button type="button" onClick={() => copyEmail(candidate.email)} className="inline-flex items-center gap-1.5 hover:text-ink" title="Copy email">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" /> {candidate.email}
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3 w-3 opacity-60" aria-hidden="true" />}
              </button>
              {candidate.phone && (
                <a href={`tel:${candidate.phone}`} className="inline-flex items-center gap-1.5 hover:text-ink">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" /> {candidate.phone}
                </a>
              )}
              {candidate.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {candidate.location}
                </span>
              )}
              <span>
                {candidate.addedBy ? `Added by ${candidate.addedBy.fullName}` : "Applied on the careers site"} on {formatDate(candidate.createdAt)}
              </span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <LinkedInButton url={candidate.linkedinUrl} />
        </div>
      </header>

      {/* Tabs */}
      <div className="mt-6 flex gap-5 overflow-x-auto overflow-y-hidden border-b border-line [scrollbar-width:none] sm:gap-6 [&::-webkit-scrollbar]:hidden" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={clsx(
              "-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 pb-3 text-[14.5px] font-medium transition-colors",
              tab === t.key ? "border-ink text-ink" : "border-transparent text-ink-muted hover:text-ink"
            )}
          >
            {t.label}
            {!!t.count && <span className="rounded-full bg-surface px-1.5 text-[12px] tabular-nums text-ink-muted">{t.count}</span>}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          {tab === "overview" &&
            (hasCv ? (
              <DocumentViewer
                url={candidate.resumeUrl}
                documentId={candidate.resumeUrl ? undefined : candidate.resumeStoragePath || undefined}
                fileName={candidate.resumeFileName || undefined}
                className="overflow-hidden rounded-2xl border border-line bg-white"
                height="75vh"
              />
            ) : (
              <EmptyCard icon={<FileText className="h-6 w-6" />} title="No CV on file" text="Add one from Files on the right, or it appears here when they apply with one." />
            ))}

          {tab === "applications" &&
            (candidate.applications.length === 0 ? (
              <EmptyCard title="Not applied to any job yet" text="Jobs they apply for, or that you add them to, show here." />
            ) : (
              <ul className="overflow-hidden rounded-2xl border border-line bg-white">
                {candidate.applications.map((app) => {
                  const pill = STAGE_PILLS[app.status] ?? { label: app.status, className: "bg-surface text-ink-muted" };
                  const step = PROGRESS_STAGES.indexOf(app.status);
                  return (
                    <li key={app.id} className="border-b border-line last:border-0">
                      <Link
                        href={`/dashboard/jobs/${app.job.id}/applicants/${candidate.id}`}
                        className="flex flex-col gap-3 px-5 py-4 hover:bg-surface/50 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-[15px] font-medium text-ink">{app.job.title}</span>
                            <span className={clsx("shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium", pill.className)}>{pill.label}</span>
                          </span>
                          <span className="mt-0.5 block truncate text-[13px] text-ink-muted">
                            {[app.job.department, app.job.location, `Applied ${formatDate(app.createdAt)}`].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        {step >= 0 && (
                          <span className="flex shrink-0 gap-1" aria-label={`Stage ${step + 1} of ${PROGRESS_STAGES.length}`}>
                            {PROGRESS_STAGES.map((s, i) => (
                              <span key={s} className={clsx("h-1.5 w-8 rounded-full", i <= step ? "bg-ink" : "bg-line")} />
                            ))}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ))}

          {tab === "interviews" &&
            (interviewCount === 0 ? (
              <EmptyCard title="No interviews yet" text="Scheduled interviews and their scorecards show here." />
            ) : (
              candidate.applications
                .filter((app) => app.interviews.length > 0)
                .map((app) => (
                  <section key={app.id} className="flex flex-col gap-2">
                    {candidate.applications.length > 1 && <h2 className="text-[13.5px] font-medium text-ink-muted">{app.job.title}</h2>}
                    <FeedbackPanel applicationId={app.id} candidateName={candidate.fullName} />
                  </section>
                ))
            ))}

          {tab === "notes" && (
            <>
              {candidate.applications.length > 0 ? (
                <div className="rounded-2xl border border-line bg-white p-4">
                  <label htmlFor="candidate-note" className="sr-only">
                    Add a note
                  </label>
                  <textarea
                    id="candidate-note"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Write a note for the team"
                    className="input h-auto min-h-[96px] resize-none py-3 leading-normal"
                  />
                  <div className="mt-3 flex justify-end">
                    <button type="button" onClick={addNote} disabled={!newNote.trim() || addingNote} className="btn btn-primary btn-sm">
                      {addingNote ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Add note
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[13.5px] text-ink-muted">Notes are kept on applications, so add them to a job first.</p>
              )}
              {notes.length === 0 ? (
                <EmptyCard title="No notes yet" text="Notes from anyone on the team show here." />
              ) : (
                <ul className="overflow-hidden rounded-2xl border border-line bg-white">
                  {notes.map((note) => (
                    <li key={note.id} className="flex gap-3 border-b border-line px-5 py-4 last:border-0">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-white">
                        {getInitials(note.user.fullName)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] text-ink-muted">
                          <span className="font-medium text-ink">{note.user.fullName}</span> · {formatDate(note.createdAt)}
                          {candidate.applications.length > 1 && ` · ${note.jobTitle}`}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-[14px] text-ink">{note.content}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {tab === "history" && <TimelineTab events={candidate.timeline || []} />}
        </div>

        {/* Sidebar */}
        <aside className="flex flex-col gap-4">
          <SideCard
            title="Files"
            meta={`${fileCount} of ${MAX_FILES}`}
            action={
              fileCount < MAX_FILES && (
                <label className={clsx("btn btn-ghost btn-sm cursor-pointer", uploading && "pointer-events-none opacity-60")}>
                  <input type="file" className="sr-only" accept={ATTACHMENT_ACCEPT} onChange={uploadFile} disabled={uploading} />
                  {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Add
                </label>
              )
            }
          >
            {fileCount === 0 ? (
              <p className="text-[13.5px] text-ink-soft">No files yet.</p>
            ) : (
              <ul className="flex flex-col">
                {candidate.resumeUrl && (
                  <FileLine
                    name={candidate.resumeFileName || "CV"}
                    meta="CV"
                    href={getFileDownloadUrl(candidate.resumeUrl, candidate.resumeStoragePath)}
                  />
                )}
                {candidate.attachments.map((a) => (
                  <FileLine
                    key={a.id}
                    name={a.fileName}
                    meta={formatFileSize(a.fileSize)}
                    href={getFileDownloadUrl(a.fileUrl, a.storagePath)}
                    deleting={deletingFile === a.id}
                    onDelete={() => deleteFile(a.id)}
                  />
                ))}
              </ul>
            )}
          </SideCard>

          <SideCard
            title="Tags"
            action={
              <Picker
                open={openPicker === "tags"}
                onToggle={() => setOpenPicker(openPicker === "tags" ? null : "tags")}
                label="Add tag"
                emptyText={allTags.length === 0 ? "No tags yet. Create them in Settings." : "Every tag is already added."}
                options={allTags.filter((t) => !taggedIds.has(t.id))}
                busyId={busyTag}
                onPick={addTag}
              />
            }
          >
            <ChipList items={candidate.tags} emptyText="No tags." busyId={busyTag} onRemove={removeTag} />
          </SideCard>

          <SideCard
            title="Talent pools"
            action={
              <Picker
                open={openPicker === "pools"}
                onToggle={() => setOpenPicker(openPicker === "pools" ? null : "pools")}
                label="Add to pool"
                emptyText={allPools.length === 0 ? "No talent pools yet." : "Already in every pool."}
                options={allPools.filter((p) => !pooledIds.has(p.id))}
                busyId={busyPool}
                onPick={addToPool}
              />
            }
          >
            <ChipList items={candidate.communities} emptyText="Not in any pool." busyId={busyPool} onRemove={removeFromPool} />
          </SideCard>
        </aside>
      </div>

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
    </div>
  );
}

function EmptyCard({ icon, title, text }: { icon?: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white px-6 py-12 text-center">
      {icon && <span className="mb-3 text-ink-soft">{icon}</span>}
      <p className="text-[15px] font-medium text-ink">{title}</p>
      <p className="mt-1 max-w-sm text-[13.5px] text-ink-muted">{text}</p>
    </div>
  );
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
  href,
  deleting,
  onDelete,
}: {
  name: string;
  meta?: string;
  href: string;
  deleting?: boolean;
  onDelete?: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <li className={clsx("-mx-2 flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-surface", deleting && "opacity-50")}>
      <FileText className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] text-ink">{name}</span>
        {meta && <span className="block text-[12px] text-ink-muted">{meta}</span>}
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
          <a href={href} download={name} aria-label={`Download ${name}`} className="btn btn-ghost btn-sm btn-icon">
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

interface ChipItem {
  id: string;
  name: string;
  color: string;
}

/** Tags and talent pools: a neutral chip with the item's own colour as a small dot */
function ChipList({
  items,
  emptyText,
  busyId,
  onRemove,
}: {
  items: ChipItem[];
  emptyText: string;
  busyId: string | null;
  onRemove: (id: string) => void;
}) {
  if (items.length === 0) return <p className="text-[13.5px] text-ink-soft">{emptyText}</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li key={item.id} className="inline-flex items-center gap-1.5 rounded-full bg-surface py-1 pl-2.5 pr-1 text-[12.5px] text-ink">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
          {item.name}
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            disabled={busyId === item.id}
            aria-label={`Remove ${item.name}`}
            className="grid h-5 w-5 place-items-center rounded-full text-ink-muted hover:bg-line hover:text-ink"
          >
            {busyId === item.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A small "+ Add" button that opens a list to pick one item from */
function Picker({
  open,
  onToggle,
  label,
  emptyText,
  options,
  busyId,
  onPick,
}: {
  open: boolean;
  onToggle: () => void;
  label: string;
  emptyText: string;
  options: ChipItem[];
  busyId: string | null;
  onPick: (id: string) => void;
}) {
  return (
    <div className="relative">
      <button type="button" onClick={onToggle} aria-expanded={open} className="btn btn-ghost btn-sm">
        <Plus className="h-3.5 w-3.5" /> {label}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={onToggle} aria-hidden="true" />
          <div role="menu" className="absolute right-0 top-full z-20 mt-1 max-h-60 w-56 overflow-y-auto rounded-xl border border-line bg-white p-1.5 shadow-card">
            {options.length === 0 ? (
              <p className="px-2.5 py-2 text-[13px] text-ink-muted">{emptyText}</p>
            ) : (
              options.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="menuitem"
                  onClick={() => onPick(o.id)}
                  disabled={busyId === o.id}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13.5px] text-ink hover:bg-surface"
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: o.color }} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{o.name}</span>
                  {busyId === o.id && <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-muted" />}
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
