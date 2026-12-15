"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import useSWR, { preload, useSWRConfig } from "swr";
import { Search, Plus, Link2, Check, Pencil, Trash2, Loader2, ExternalLink, Send } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import SuccessModal from "@/components/modals/SuccessModal";
import { PipelineBar, PipelineLegend, type PipelineCounts } from "@/components/ui/PipelineBar";
import { useUser } from "@/contexts/UserContext";
import { Select } from "@/components/ui/Select";

interface Job {
  id: string;
  title: string;
  location: string | null;
  department: string | null;
  employmentType: string;
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";
  visibility: string;
  createdAt: string;
  publishedAt: string | null;
  createdBy: { id: string; fullName: string } | null;
  pipeline: PipelineCounts & { rejected: number };
  /** Names of the people hired, oldest hire first */
  hiredNames?: string[];
  totalApplications: number;
}

interface JobsResponse {
  success: boolean;
  data: Job[];
  pagination?: { page: number; totalPages: number; total: number; hasNext: boolean; hasPrev: boolean };
  statusCounts?: Partial<Record<Job["status"], number>>;
}

interface ApprovalsResponse {
  success: boolean;
  data: Array<{ id: string; status: string; job: { id: string } }>;
}

// Tabs map to the real job statuses
const TABS = [
  { key: "ACTIVE", label: "Open" },
  { key: "PAUSED", label: "On hold" },
  { key: "DRAFT", label: "Drafts" },
  { key: "ARCHIVED", label: "Closed" },
  { key: "ALL", label: "All" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const PAGE_LIMIT = 20;
const SEARCH_DEBOUNCE_MS = 300;
const COPIED_RESET_MS = 2000;

const STATUS_LABEL: Record<Job["status"], string> = {
  ACTIVE: "Open",
  PAUSED: "On hold",
  DRAFT: "Draft",
  ARCHIVED: "Closed",
};

const careersBaseUrl = process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";

function formatDate(value: string | null): string {
  if (!value) return "Not posted";
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function JobsPage() {
  const { mutate, fetcher, cache } = useSWRConfig();
  const { canApproveJobs } = useUser();
  // ?tab=DRAFT opens a tab directly (the old drafts page links here)
  const [tab, setTab] = useState<TabKey>("ACTIVE");
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("tab");
    if (TABS.some((t) => t.key === fromUrl)) setTab(fromUrl as TabKey);
  }, []);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [page, setPage] = useState(1);
  const [copiedJobId, setCopiedJobId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Job | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // A new search or department starts again at page 1 (tab clicks reset it themselves)
  useEffect(() => setPage(1), [debouncedSearch, department]);

  const urlFor = useCallback(
    (tabKey: TabKey, pageNumber: number) => {
      const params = new URLSearchParams({ page: String(pageNumber), limit: String(PAGE_LIMIT) });
      if (tabKey !== "ALL") params.set("status", tabKey);
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (department) params.set("department", department);
      return `/api/jobs?${params}`;
    },
    [debouncedSearch, department]
  );
  const jobsUrl = urlFor(tab, page);

  const { data: jobsData } = useSWR<JobsResponse>(jobsUrl, { refreshInterval: 30000, keepPreviousData: true });

  // Load every tab's first page in the background, so switching tabs is instant
  const prefetchTab = useCallback(
    (tabKey: TabKey) => {
      const url = urlFor(tabKey, 1);
      if (fetcher && cache.get(url) === undefined) preload(url, fetcher);
    },
    [cache, fetcher, urlFor]
  );
  const firstPageLoaded = jobsData !== undefined;
  useEffect(() => {
    if (firstPageLoaded) TABS.forEach((t) => prefetchTab(t.key));
  }, [firstPageLoaded, prefetchTab]);

  const selectTab = (tabKey: TabKey) => {
    setPage(1);
    setTab(tabKey);
  };
  const { data: approvalsData } = useSWR<ApprovalsResponse>("/api/jobs/approvals", { refreshInterval: 30000 });

  // While another tab's list is still on screen, show only the jobs that belong to this tab,
  // so the old list never shows under the new tab
  const jobs = useMemo(() => {
    const list = jobsData?.success ? jobsData.data : [];
    return tab === "ALL" ? list : list.filter((job) => job.status === tab);
  }, [jobsData, tab]);
  const counts = jobsData?.statusCounts ?? {};
  const totalAll = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);

  const awaitingApproval = useMemo(
    () =>
      new Set(
        (approvalsData?.data ?? [])
          .filter((a) => a.status === "PENDING" || a.status === "REVISION_SUBMITTED")
          .map((a) => a.job.id)
      ),
    [approvalsData]
  );
  const pendingApprovals = awaitingApproval.size;
  const changesRequested = useMemo(
    () => new Set((approvalsData?.data ?? []).filter((a) => a.status === "MORE_INFO_REQUESTED").map((a) => a.job.id)),
    [approvalsData]
  );

  // Approvers publish a draft straight away; recruiters send it for approval
  const submitDraft = async (job: Job) => {
    setSubmittingId(job.id);
    try {
      const res = await fetch(`/api/jobs/${job.id}/approval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: canApproveJobs ? "publish" : "submit" }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setNotice(
        canApproveJobs
          ? { title: "Published", message: `"${job.title}" is live on the careers site.`, type: "success" }
          : { title: "Sent for approval", message: `A hiring manager will review "${job.title}".`, type: "success" }
      );
      mutate(jobsUrl);
      mutate("/api/jobs/approvals");
    } catch (err) {
      setNotice({ title: "Couldn't send it", message: err instanceof Error && err.message ? err.message : "Please try again.", type: "error" });
    } finally {
      setSubmittingId(null);
    }
  };

  // Departments seen so far, for the filter
  const [departments, setDepartments] = useState<string[]>([]);
  useEffect(() => {
    const seen = jobs.map((j) => j.department).filter((d): d is string => !!d);
    setDepartments((prev) => {
      const merged = Array.from(new Set([...prev, ...seen])).sort();
      return merged.length === prev.length ? prev : merged;
    });
  }, [jobs]);

  const copyLink = async (jobId: string) => {
    try {
      await navigator.clipboard.writeText(`${careersBaseUrl}/jobs/${jobId}`);
      setCopiedJobId(jobId);
      setTimeout(() => setCopiedJobId(null), COPIED_RESET_MS);
    } catch {
      setNotice({ title: "Couldn't copy", message: "Copy the link from the job page instead.", type: "error" });
    }
  };

  const deleteJob = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/jobs/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      setNotice(
        data.success
          ? { title: "Job deleted", message: `"${deleteTarget.title}" was deleted.`, type: "success" }
          : { title: "Couldn't delete", message: data.error || "Please try again.", type: "error" }
      );
      mutate(jobsUrl);
      mutate("/api/jobs/approvals");
    } catch {
      setNotice({ title: "Couldn't delete", message: "Please check your connection and try again.", type: "error" });
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  };

  const tabCount = (key: TabKey) => (key === "ALL" ? totalAll : counts[key] ?? 0);

  return (
    <div className="flex w-full max-w-[1240px] flex-col gap-6 px-4 py-7 sm:px-8 lg:pb-12">
      {/* Title */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.03em] text-ink">Jobs</h1>
          <p className="text-[15px] text-ink-muted">Every role and where its candidates are.</p>
          <PipelineLegend className="mt-1.5" />
        </div>
        <div className="flex flex-wrap gap-2">
          {(canApproveJobs || pendingApprovals > 0) && (
            <Link
              href="/dashboard/jobs/approvals"
              className="btn btn-secondary"
            >
              Approvals
              {pendingApprovals > 0 && (
                <span className="rounded-full bg-primary px-1.5 text-[12px] font-semibold text-white">{pendingApprovals}</span>
              )}
            </Link>
          )}
                      <Link
              href="/dashboard/jobs/new"
              className="btn btn-primary"
            >
              <Plus className="h-4 w-4" /> Post a job
            </Link>
        </div>
      </section>

      {/* Tabs and filters */}
      <section className="flex flex-col gap-4">
        <div role="tablist" aria-label="Job status" className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => selectTab(t.key)}
              onMouseEnter={() => prefetchTab(t.key)}
              onFocus={() => prefetchTab(t.key)}
              className={clsx("btn h-9 gap-2 rounded-[10px]", tab === t.key ? "btn-dark" : "btn-secondary")}
            >
              {t.label}
              <span className={clsx("font-mono text-[12px]", tab === t.key ? "text-white/70" : "text-ink-muted")}>{tabCount(t.key)}</span>
            </button>
          ))}
        </div>
        <div className="flex w-full items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search jobs"
              aria-label="Search jobs"
              className="h-9 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-[14px] focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10"
            />
          </div>
          {departments.length > 0 && (
            <Select
              value={department}
              onChange={setDepartment}
              aria-label="Department"
              options={[{ value: "", label: "All departments" }, ...departments.map((d) => ({ value: d, label: d }))]}
              className="!h-9"
            />
          )}
        </div>
      </section>

      {/* Table */}
      {!jobsData ? (
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[76px] animate-pulse border-b border-line last:border-0" />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-2xl border border-line bg-white">
          <EmptyState
            icon={Search}
            title={debouncedSearch || department ? "No jobs match" : tab === "ACTIVE" ? "No open jobs" : "Nothing here yet"}
            description={
              debouncedSearch || department
                ? "Try a different search or department."
                : tab === "ACTIVE"
                  ? "Post a job to start receiving applications."
                  : "Jobs with this status will show up here."
            }
          />
        </div>
      ) : (
        <div className="relative overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[900px] text-left">
            <thead>
              <tr className="border-b border-line text-[12.5px] text-ink-muted">
                <th scope="col" className="min-w-[240px] px-6 py-3 font-medium">Role</th>
                <th scope="col" className="w-[30%] px-4 py-3 font-medium">Pipeline</th>
                <th scope="col" className="px-4 py-3 font-medium">Owner</th>
                <th scope="col" className="px-4 py-3 font-medium">Posted</th>
                <th scope="col" className="px-6 py-3 text-right font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="motion-stagger">
              {jobs.map((job) => {
                const active = job.pipeline.new + job.pipeline.screening + job.pipeline.interview + job.pipeline.offer;
                const meta = [job.department, job.location, tab === "ALL" || job.status !== tab ? STATUS_LABEL[job.status] : null]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <tr key={job.id} className="border-b border-line last:border-0 hover:bg-surface/50">
                    <th scope="row" className="px-6 py-4 align-middle font-normal">
                      <div className="flex flex-col gap-0.5">
                        <Link href={`/dashboard/jobs/${job.id}`} className="text-[15px] font-medium text-ink hover:underline">
                          {job.title}
                        </Link>
                        <span className="text-[13px] text-ink-muted">
                          {meta}
                          {awaitingApproval.has(job.id) && (
                            <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-[11.5px] font-medium text-ink-muted">
                              Waiting for approval
                            </span>
                          )}
                          {changesRequested.has(job.id) && (
                            <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[11.5px] font-medium text-amber-800">
                              Changes requested
                            </span>
                          )}
                        </span>
                      </div>
                    </th>
                    <td className="px-4 py-4 align-middle">
                      {active > 0 ? (
                        <Link href={`/dashboard/jobs/${job.id}`} className="flex flex-col gap-1.5">
                          <PipelineBar counts={job.pipeline} />
                          <span className="flex gap-3 text-[12.5px] text-ink-muted">
                            <span><b className="font-semibold text-ink">{job.pipeline.new}</b> new</span>
                            <span><b className="font-semibold text-ink">{job.pipeline.screening}</b> screen</span>
                            <span><b className="font-semibold text-ink">{job.pipeline.interview}</b> interview</span>
                            <span><b className="font-semibold text-ink">{job.pipeline.offer}</b> offer</span>
                          </span>
                        </Link>
                      ) : (
                        <span className="text-[13px] text-ink-muted">
                          {job.pipeline.hired ? (
                            job.hiredNames && job.hiredNames.length > 0 ? (
                              <>
                                Hired <span className="font-medium text-ink">{formatHiredNames(job.hiredNames)}</span>
                              </>
                            ) : (
                              `${job.pipeline.hired} hired`
                            )
                          ) : (
                            "No applicants yet"
                          )}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 align-middle text-[14px] text-ink">{job.createdBy?.fullName ?? "Unknown"}</td>
                    <td className="whitespace-nowrap px-4 py-4 align-middle text-[14px] text-ink-muted">
                      {formatDate(job.publishedAt)}
                    </td>
                    <td className="px-6 py-4 align-middle">
                      <div className="flex items-center justify-end gap-2">
                        {job.status === "ACTIVE" && job.visibility === "PUBLIC" && (
                          <>
                            <button
                              type="button"
                              onClick={() => copyLink(job.id)}
                              aria-label={`Copy the careers link for ${job.title}`}
                              className="btn btn-secondary btn-sm whitespace-nowrap"
                            >
                              {copiedJobId === job.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> Copied
                                </>
                              ) : (
                                <>
                                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" /> Copy link
                                </>
                              )}
                            </button>
                            <a
                              href={`${careersBaseUrl}/jobs/${job.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`View the ${job.title} post on the careers site`}
                              className="btn btn-secondary btn-sm whitespace-nowrap"
                            >
                              View job post <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          </>
                        )}
                        {job.status === "DRAFT" && !awaitingApproval.has(job.id) && (
                          <>
                            {!changesRequested.has(job.id) && (
                              <button
                                type="button"
                                disabled={submittingId === job.id}
                                onClick={() => submitDraft(job)}
                                className="btn btn-dark btn-sm"
                              >
                                {submittingId === job.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                {canApproveJobs ? "Publish" : "Send for approval"}
                              </button>
                            )}
                            <Link
                              href={`/dashboard/jobs/${job.id}/edit`}
                              title="Edit draft"
                              aria-label={`Edit ${job.title}`}
                              className="btn btn-ghost btn-sm btn-icon"
                            >
                              <Pencil className="h-4 w-4" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(job)}
                              title="Delete draft"
                              aria-label={`Delete ${job.title}`}
                              className="btn btn-ghost btn-sm btn-icon"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {jobsData?.pagination && jobsData.pagination.totalPages > 1 && (
          <div className="flex items-center gap-2 text-[13.5px] text-ink-muted">
            <button
              type="button"
              disabled={!jobsData.pagination.hasPrev}
              onClick={() => setPage((p) => p - 1)}
              className="btn btn-secondary btn-sm"
            >
              Previous
            </button>
            Page {jobsData.pagination.page} of {jobsData.pagination.totalPages}
            <button
              type="button"
              disabled={!jobsData.pagination.hasNext}
              onClick={() => setPage((p) => p + 1)}
              className="btn btn-secondary btn-sm"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="delete-job-title">
          <button type="button" aria-label="Cancel" className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={() => setDeleteTarget(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-modal">
            <h2 id="delete-job-title" className="text-[18px] font-semibold text-ink">Delete this draft?</h2>
            <p className="mt-2 text-[14.5px] text-ink-muted">
              &quot;{deleteTarget.title}&quot; will be deleted. This can&apos;t be undone.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={deleteJob}
                disabled={isDeleting}
                className="btn btn-primary"
              >
                {isDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <SuccessModal
        isOpen={!!notice}
        onClose={() => setNotice(null)}
        title={notice?.title ?? ""}
        message={notice?.message ?? ""}
        type={notice?.type ?? "success"}
      />
    </div>
  );
}

/** "Sara", "Sara and Omar", or "Sara, Omar and 2 more" */
const MAX_HIRED_NAMES_SHOWN = 2;
function formatHiredNames(names: string[]): string {
  if (names.length <= MAX_HIRED_NAMES_SHOWN) return names.join(" and ");
  return `${names.slice(0, MAX_HIRED_NAMES_SHOWN).join(", ")} and ${names.length - MAX_HIRED_NAMES_SHOWN} more`;
}
