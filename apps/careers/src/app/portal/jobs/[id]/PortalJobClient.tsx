"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { clsx } from "clsx";
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Check,
  ChevronRight,
  Clock,
  FileText,
  LayoutDashboard,
  Loader2,
  MapPin,
  Send,
  Upload,
  X,
} from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { JobSections, formatEmploymentType, getTimeAgo, type JobDetail } from "@/components/JobSections";
import {
  ApplicantDetailsFields,
  type ApplicantDetailsErrors,
  type ApplicantDetailsValue,
} from "@/components/ApplicantDetailsFields";
import { linkedInHandle, validateApplicantDetails } from "@/lib/applicant-details";
import { joinPhone, splitPhone } from "@/lib/phone";

const ACCEPTED_EXTENSIONS = ["pdf", "doc", "docx"];
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_NOTE_CHARS = 5000;
const CV_FILE_PATH = "/api/portal/my-profile/cv/file";

interface ProfileData {
  phone?: string | null;
  location?: string | null;
  linkedinUrl?: string | null;
  resumeFileName?: string | null;
}

interface SavedDocument {
  id: string;
  name: string;
  size: number;
  url: string;
}

interface MeData {
  applications?: { status: string; appliedAt: string; job: { id: string } | null }[];
}

interface PortalJobClientProps {
  jobId: string;
  source: string | null;
}

/** Checks a one-off CV before it is sent; returns a message when it can't be used. */
function problemWith(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (!ACCEPTED_EXTENSIONS.includes(ext)) return "Please use a PDF, DOC or DOCX file.";
  if (file.size > MAX_FILE_BYTES) return "Files can be up to 10 MB.";
  return null;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * A job seen from inside the candidate portal. The page keeps the portal's
 * sidebar, and applying is one step: the CV and documents saved in
 * My profile are already attached, so most people only check and send.
 */
export function PortalJobClient({ jobId, source }: PortalJobClientProps) {
  const jobRes = useSWR<{ success: boolean; data: JobDetail }>(`/api/careers/jobs/${encodeURIComponent(jobId)}`, {
    revalidateOnFocus: false,
  });
  const me = useSWR<{ success: boolean; data: MeData }>("/api/portal/auth/me", { revalidateOnFocus: false });
  const profile = useSWR<{ success: boolean; data: ProfileData }>("/api/portal/my-profile", { revalidateOnFocus: false });
  const docs = useSWR<{ success: boolean; data: { documents: SavedDocument[] } }>("/api/portal/my-profile/documents", {
    revalidateOnFocus: false,
  });

  const job = jobRes.data?.data;
  const savedCv = profile.data?.data?.resumeFileName ?? null;
  const savedDocs = docs.data?.data.documents ?? [];
  const applied = me.data?.data?.applications?.find((a) => a.job?.id === jobId && a.status !== "WITHDRAWN");

  const [details, setDetails] = useState<ApplicantDetailsValue>(() => ({ ...splitPhone(null), location: "", linkedinUrl: "" }));
  const [detailErrors, setDetailErrors] = useState<ApplicantDetailsErrors>({});
  // Show the form until the profile says the details are already there
  const [editingDetails, setEditingDetails] = useState(true);
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [oneOffCv, setOneOffCv] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sentAt, setSentAt] = useState<string | null>(null);
  const cvInput = useRef<HTMLInputElement>(null);

  // Fill the form from the profile once it arrives.
  const profileData = profile.data?.data;
  useEffect(() => {
    if (!profileData) return;
    setDetails({
      ...splitPhone(profileData.phone),
      location: profileData.location || "",
      linkedinUrl: linkedInHandle(profileData.linkedinUrl),
    });
    // Ask for the details up front only when something required is missing.
    setEditingDetails(!profileData.phone || !profileData.location);
  }, [profileData]);

  // Every saved document goes along unless the candidate unticks it.
  const docIds = savedDocs.map((d) => d.id).join(",");
  useEffect(() => {
    setSelectedDocs(docIds ? docIds.split(",") : []);
  }, [docIds]);

  const toggleDoc = (id: string) =>
    setSelectedDocs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const pickCv = () => {
    const file = cvInput.current?.files?.[0];
    if (!file) return;
    const problem = problemWith(file);
    if (problem) setError(problem);
    else {
      setOneOffCv(file);
      setError("");
    }
    if (cvInput.current) cvInput.current.value = "";
  };

  const apply = async () => {
    const phone = joinPhone(details.callingCode, details.localNumber);
    const checked = validateApplicantDetails({ phone, location: details.location, linkedinUrl: details.linkedinUrl });
    if ("errors" in checked) {
      setDetailErrors(checked.errors);
      setEditingDetails(true);
      setError("Please complete your details below, then apply.");
      return;
    }
    setDetailErrors({});
    if (!oneOffCv && !savedCv) {
      setError("Add your CV first. You can save it in My profile or attach one just for this job.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const body = new FormData();
      body.append("jobId", jobId);
      body.append("source", source || "Candidate portal");
      body.append("phone", phone);
      body.append("location", details.location.trim());
      if (details.linkedinUrl.trim()) body.append("linkedinUrl", details.linkedinUrl.trim());
      if (note.trim()) body.append("coverLetter", note.trim());
      if (oneOffCv) body.append("cv", oneOffCv);
      for (const id of selectedDocs) body.append("documentIds", id);

      const res = await fetch("/api/careers/apply", { method: "POST", body });
      const result = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !result.success) throw new Error(result.error || "We couldn't send your application. Please try again.");
      setSentAt(new Date().toISOString());
      void me.mutate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't send your application. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (jobRes.error || (jobRes.data && !jobRes.data.success)) {
    return (
      <PortalLayout>
        <div className="mx-auto w-full max-w-content px-5 py-16 text-center sm:px-8 lg:px-12">
          <h1 className="text-[24px] font-semibold text-ink">This role isn&apos;t available</h1>
          <p className="mt-2 text-[15px] text-ink-muted">It may have been filled or taken down.</p>
          <Link href="/portal/jobs" className="btn-primary mt-6">
            Browse open roles
          </Link>
        </div>
      </PortalLayout>
    );
  }

  if (!job) {
    return (
      <PortalLayout>
        <div className="mx-auto w-full max-w-content px-5 py-10 sm:px-8 lg:px-12">
          <div className="h-4 w-40 animate-pulse rounded bg-line" />
          <div className="mt-6 h-10 w-2/3 animate-pulse rounded bg-line" />
          <div className="mt-10 grid gap-8 lg:grid-cols-3">
            <div className="h-64 animate-pulse rounded-2xl bg-line lg:col-span-2" />
            <div className="h-80 animate-pulse rounded-2xl bg-line" />
          </div>
        </div>
      </PortalLayout>
    );
  }

  const open = job.status === "ACTIVE";
  const loadingApplyData = profile.isLoading || docs.isLoading || me.isLoading;
  const appliedOn = sentAt ?? applied?.appliedAt ?? null;
  const fileCount = (oneOffCv || savedCv ? 1 : 0) + selectedDocs.length;

  return (
    <PortalLayout>
      <div className="mx-auto w-full max-w-content px-5 py-10 sm:px-8 lg:px-12">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-ink-muted">
          <Link href="/portal/jobs" className="inline-flex items-center gap-1.5 transition-colors hover:text-ink">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Browse jobs
          </Link>
          <ChevronRight className="h-4 w-4 text-ink-soft" aria-hidden="true" />
          <span className="truncate font-medium text-ink">{job.title}</span>
        </nav>

        {job.department && <p className="eyebrow mb-3">{job.department}</p>}
        <h1 className="max-w-4xl text-[32px] font-semibold leading-[1.05] tracking-tightest text-ink sm:text-[40px]">{job.title}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px] text-ink-muted">
          {job.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {job.location}
            </span>
          )}
          {job.employmentType && (
            <span className="inline-flex items-center gap-1.5">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
              {formatEmploymentType(job.employmentType)}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-4 w-4" aria-hidden="true" />
            Posted {getTimeAgo(job.createdAt).toLowerCase()}
          </span>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <JobSections job={job} applyingTitle="One click" applyingHint="Your saved CV and documents are sent for you." />
          </div>

          <aside className="min-w-0 lg:col-span-1">
            <div className="sticky top-24 rounded-2xl border border-line bg-white p-6">
              {appliedOn ? (
                <div role="status" aria-live="polite" className="text-center">
                  {/* Animate only right after sending, not when coming back to a job already applied to */}
                  <SuccessBadge animate={Boolean(sentAt)} />
                  <h2
                    className={clsx("mt-4 text-[19px] font-semibold tracking-[-0.01em] text-ink", sentAt && "success-rise")}
                    style={sentAt ? { animationDelay: "380ms" } : undefined}
                  >
                    {sentAt ? "Application submitted" : "You've applied"}
                  </h2>
                  <p
                    className={clsx("mt-1.5 text-[14px] leading-relaxed text-ink-muted", sentAt && "success-rise")}
                    style={sentAt ? { animationDelay: "480ms" } : undefined}
                  >
                    {sentAt
                      ? `Your application for ${job.title} was submitted successfully. You can follow its progress in the Applications tab.`
                      : `You applied on ${formatDate(appliedOn)}. You can follow its progress in the Applications tab.`}
                  </p>
                  <div className={clsx(sentAt && "success-rise")} style={sentAt ? { animationDelay: "580ms" } : undefined}>
                    <Link href="/portal" className="btn-primary mt-5 w-full">
                      <LayoutDashboard className="h-[18px] w-[18px]" aria-hidden="true" />
                      Go to Applications
                    </Link>
                    <Link href="/portal/jobs" className="btn-ghost mt-2 w-full">
                      Browse more jobs
                    </Link>
                  </div>
                </div>
              ) : !open ? (
                <div>
                  <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">Applications are closed</h2>
                  <p className="mt-1 text-[14px] text-ink-muted">This role is no longer taking applications.</p>
                  <Link href="/portal/jobs" className="btn-secondary mt-5 w-full">
                    See other roles
                  </Link>
                </div>
              ) : loadingApplyData ? (
                <div className="space-y-3" aria-busy="true">
                  <div className="h-5 w-32 animate-pulse rounded bg-line" />
                  <div className="h-16 animate-pulse rounded-xl bg-line" />
                  <div className="h-16 animate-pulse rounded-xl bg-line" />
                  <div className="h-11 animate-pulse rounded-xl bg-line" />
                </div>
              ) : (
                <div>
                  <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">Easy apply</h2>
                  <p className="mt-1 text-[13.5px] text-ink-muted">
                    {fileCount > 0 ? `${fileCount} ${fileCount === 1 ? "file" : "files"} from your profile will be sent.` : "Add your CV to apply."}
                  </p>

                  <button type="button" onClick={apply} disabled={submitting} className="btn-accent mt-4 w-full">
                    {submitting ? (
                      <>
                        <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
                        Sending…
                      </>
                    ) : (
                      <>
                        <Send className="h-[18px] w-[18px]" aria-hidden="true" />
                        Apply now
                      </>
                    )}
                  </button>
                  {error && (
                    <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13.5px] text-red-700">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* What gets sent: check it here, the button above sends it */}
                  <div className="mt-5 border-t border-line" />

                  {/* CV */}
                  <p className="mb-2 mt-5 text-[12.5px] font-medium uppercase tracking-[0.06em] text-ink-soft">CV</p>
                  <input ref={cvInput} type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={pickCv} />
                  {oneOffCv ? (
                    <FileChip
                      name={oneOffCv.name}
                      detail={`Just for this job · ${formatSize(oneOffCv.size)}`}
                      action={
                        <button type="button" onClick={() => setOneOffCv(null)} aria-label="Use my saved CV instead" className="btn-ghost btn-sm w-8 px-0">
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      }
                    />
                  ) : savedCv ? (
                    <FileChip
                      name={savedCv}
                      href={CV_FILE_PATH}
                      detail="Saved in My profile"
                      action={
                        <button type="button" onClick={() => cvInput.current?.click()} className="btn-ghost btn-sm">
                          Change
                        </button>
                      }
                    />
                  ) : (
                    <div className="rounded-xl border border-dashed border-gray-300 p-4 text-center">
                      <p className="text-[13.5px] text-ink-muted">No CV saved yet.</p>
                      <div className="mt-3 flex flex-wrap justify-center gap-2">
                        <Link href="/portal/my-profile" className="btn-secondary btn-sm">
                          Save one in My profile
                        </Link>
                        <button type="button" onClick={() => cvInput.current?.click()} className="btn-ghost btn-sm">
                          <Upload className="h-4 w-4" aria-hidden="true" />
                          Attach for this job
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Other documents */}
                  {savedDocs.length > 0 && (
                    <>
                      <p className="mb-2 mt-5 text-[12.5px] font-medium uppercase tracking-[0.06em] text-ink-soft">Documents</p>
                      <div className="space-y-1.5">
                        {savedDocs.map((doc) => {
                          const on = selectedDocs.includes(doc.id);
                          return (
                            <label
                              key={doc.id}
                              className={clsx(
                                "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors",
                                on ? "border-ink/20 bg-surface/60" : "border-line hover:bg-surface/40"
                              )}
                            >
                              <input type="checkbox" checked={on} onChange={() => toggleDoc(doc.id)} className="sr-only" />
                              <span
                                aria-hidden="true"
                                className={clsx(
                                  "grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors",
                                  on ? "border-ink bg-ink text-white" : "border-gray-300 bg-white"
                                )}
                              >
                                {on && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[14px] text-ink">{doc.name}</span>
                                <span className="block text-[12.5px] text-ink-muted">{formatSize(doc.size)}</span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </>
                  )}
                  <Link href="/portal/my-profile" className="mt-2 inline-block text-[13px] font-medium text-ink-muted underline-offset-2 hover:text-ink hover:underline">
                    Manage files in My profile
                  </Link>

                  {/* Contact details */}
                  <p className="mb-2 mt-5 text-[12.5px] font-medium uppercase tracking-[0.06em] text-ink-soft">Your details</p>
                  {editingDetails ? (
                    <div className="space-y-3">
                      <ApplicantDetailsFields idPrefix="portal-apply" value={details} onChange={setDetails} errors={detailErrors} />
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3 rounded-xl border border-line px-3 py-2.5">
                      <div className="min-w-0 text-[14px]">
                        <p className="truncate text-ink">{joinPhone(details.callingCode, details.localNumber)}</p>
                        <p className="truncate text-ink-muted">{details.location}</p>
                        {details.linkedinUrl && <p className="truncate text-ink-muted">linkedin.com/in/{details.linkedinUrl}</p>}
                      </div>
                      <button type="button" onClick={() => setEditingDetails(true)} className="btn-ghost btn-sm">
                        Edit
                      </button>
                    </div>
                  )}

                  {/* Optional note */}
                  {showNote ? (
                    <div className="mt-5">
                      <label htmlFor="portal-apply-note" className="mb-2 block text-[12.5px] font-medium uppercase tracking-[0.06em] text-ink-soft">
                        Note to the hiring team
                      </label>
                      <textarea
                        id="portal-apply-note"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        maxLength={MAX_NOTE_CHARS}
                        rows={4}
                        placeholder="Optional. A few lines on why this role fits you."
                        className="w-full rounded-xl border border-line px-3 py-2.5 text-[14px] text-ink outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/10"
                      />
                    </div>
                  ) : (
                    <button type="button" onClick={() => setShowNote(true)} className="btn-ghost btn-sm mt-4 -ml-3">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                      Add a note (optional)
                    </button>
                  )}

                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </PortalLayout>
  );
}

function FileChip({ name, detail, href, action }: { name: string; detail: string; href?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-black/[0.04]">
        <FileText className="h-4 w-4 text-ink-muted" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className="block truncate text-[14px] font-medium text-ink hover:underline">
            {name}
          </a>
        ) : (
          <span className="block truncate text-[14px] font-medium text-ink">{name}</span>
        )}
        <span className="block text-[12.5px] text-ink-muted">{detail}</span>
      </span>
      {action}
    </div>
  );
}

/** Green tick badge. When animate is on it pops in, pulses once and draws its tick. */
function SuccessBadge({ animate }: { animate: boolean }) {
  return (
    <span className={clsx("relative mx-auto grid h-14 w-14 place-items-center rounded-full bg-green-50", animate && "success-pop")}>
      {animate && <span aria-hidden="true" className="success-ring absolute inset-0 rounded-full bg-green-100" />}
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="relative h-7 w-7 text-green-700" aria-hidden="true">
        <circle cx="12" cy="12" r="10" className={clsx(animate && "success-draw-circle")} />
        <path d="m9 12 2 2 4-4" className={clsx(animate && "success-draw-tick")} />
      </svg>
    </span>
  );
}
