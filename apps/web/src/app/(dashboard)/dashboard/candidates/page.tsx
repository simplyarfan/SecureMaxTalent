"use client";

import { Suspense, useCallback, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import useSWR, { preload, useSWRConfig } from "swr";
import {
  Search,
  X,
  Download,
  UserPlus,
  Users,
  Loader2,
} from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import AddCandidateModal from "@/components/modals/AddCandidateModal";

interface AddedByUser {
  id: string;
  fullName: string;
  role: string;
}

interface Candidate {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  location: string | null;
  source: string | null;
  skills: string[];
  experienceYears: number | null;
  currentTitle: string | null;
  currentCompany: string | null;
  createdAt: string;
  accountId: string | null; // null = not registered on careers portal
  isAnonymous?: boolean; // true = guest applicant (anonymous application)
  guestApplicantId?: string; // Original guest applicant ID for linking
  addedBy: AddedByUser | null;
  applications: {
    id: string;
    jobId?: string;
    status: string;
    job: {
      id: string;
      title: string;
      department: string | null;
    };
  }[];
  tags: {
    id: string;
    name: string;
    color: string;
  }[];
  communities: {
    id: string;
    name: string;
    color: string;
  }[];
}

interface TagItem {
  id: string;
  name: string;
  color: string;
  candidateCount: number;
}

interface CommunityItem {
  id: string;
  name: string;
  color: string;
  memberCount: number;
}

const pipelineStages = [
  { key: "all", label: "All" },
  { key: "NEW", label: "New" },
  { key: "SCREENING", label: "Screening" },
  { key: "INTERVIEW", label: "Interview" },
  { key: "OFFER", label: "Offer" },
  { key: "HIRED", label: "Hired" },
  { key: "REJECTED", label: "Rejected" },
];

// Where a candidate came from, mapped to the API's `origin` filter
const sourceOptions = ["All Sources", "Added by recruiter", "Careers site"];
const sourceToOrigin: Record<string, string> = {
  "Added by recruiter": "recruiter",
  "Careers site": "careers",
};

const sortOptions = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name A to Z" },
] as const;
type SortOption = (typeof sortOptions)[number]["value"];

const SEARCH_DEBOUNCE_MS = 300;
const PAGE_LIMIT = 20;
// How a team member's role reads under their name in the "Added by" column
const roleLabels: Record<string, string> = {
  ADMIN: "Admin",
  RECRUITER: "Recruiter",
  HIRING_MANAGER: "Hiring manager",
};

// Colours for the small stage pill shown next to each application
const stageStyles: Record<string, { label: string; className: string }> = {
  NEW: { label: "New", className: "bg-surface text-ink" },
  SCREENING: { label: "Screening", className: "bg-surface text-ink" },
  INTERVIEW: { label: "Interview", className: "bg-surface text-ink" },
  OFFER: { label: "Offer", className: "bg-amber-50 text-amber-700" },
  HIRED: { label: "Hired", className: "bg-emerald-50 text-emerald-700" },
  REJECTED: { label: "Rejected", className: "bg-red-50 text-red-700" },
  WITHDRAWN: { label: "Withdrew", className: "bg-surface text-ink-muted" },
  HIRED_ELSEWHERE: { label: "Hired elsewhere", className: "bg-surface text-ink-muted" },
};

function StagePill({ status }: { status: string }) {
  const style = stageStyles[status] ?? { label: status, className: "bg-surface text-ink-muted" };
  return (
    <span className={clsx("inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", style.className)}>
      {style.label}
    </span>
  );
}

import { getInitials } from "@/lib/shared-utils";
import { Select } from "@/components/ui/Select";
import { formatSource } from "@/lib/source-label";

interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

interface CandidatesResponse {
  success: boolean;
  data: Candidate[];
  pagination?: PaginationInfo;
  stageCounts?: Record<string, number>;
  allCount?: number;
}

interface TagsResponse {
  success: boolean;
  data: TagItem[];
}

interface CommunitiesResponse {
  success: boolean;
  data: CommunityItem[];
}

function CandidatesContent() {
  const router = useRouter();
  // Dashboard shortcuts link here with ?stage=NEW, ?stage=INTERVIEW and so on,
  // and the top-bar search links here with ?q=name
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q")?.trim() ?? "";
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  // A new top-bar search while already on this page
  useEffect(() => {
    setSearchQuery(initialQuery);
  }, [initialQuery]);
  const stageParam = searchParams.get("stage");
  const [activeStage, setActiveStage] = useState(
    stageParam && pipelineStages.some((stage) => stage.key === stageParam) ? stageParam : "all"
  );
  const [selectedSource, setSelectedSource] = useState("All Sources");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedCommunities, setSelectedCommunities] = useState<string[]>([]);
  const [selectedCandidates, setSelectedCandidates] = useState<string[]>([]);


  const [showAddModal, setShowAddModal] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  // Check URL param on mount and clean it up after opening the modal.
  useEffect(() => {
    const shouldOpenModal =
      new URLSearchParams(window.location.search).get("addCandidate") === "true";
    if (shouldOpenModal) {
      setShowAddModal(true);
      // Remove the query parameter from URL after a short delay to prevent issues
      const timer = setTimeout(() => {
        router.replace("/dashboard/candidates", { scroll: false });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [router]);

  // Wait for typing to pause before hitting the API
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Any change to what is being looked at starts again from page 1
  const selectedTagsKey = selectedTags.join(",");
  const selectedCommunitiesKey = selectedCommunities.join(",");
  useEffect(() => {
    setCurrentPage(1);
    setSelectedCandidates([]);
  }, [debouncedSearch, activeStage, selectedSource, selectedTagsKey, selectedCommunitiesKey, sortBy]);

  // Filtering, sorting and paging all happen on the server
  const origin = sourceToOrigin[selectedSource];
  const urlFor = useCallback(
    (stageKey: string, pageNumber: number) => {
      const params = new URLSearchParams();
      params.set("page", String(pageNumber));
      params.set("limit", String(PAGE_LIMIT));
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (stageKey !== "all") params.set("stage", stageKey);
      if (origin) params.set("origin", origin);
      if (selectedTagsKey) params.set("tags", selectedTagsKey);
      if (selectedCommunitiesKey) params.set("communities", selectedCommunitiesKey);
      if (sortBy !== "newest") params.set("sort", sortBy);
      return `/api/candidates?${params.toString()}`;
    },
    [debouncedSearch, origin, selectedTagsKey, selectedCommunitiesKey, sortBy]
  );
  const candidatesUrl = urlFor(activeStage, currentPage);

  const {
    data: candidatesData,
    mutate: mutateCandidates,
    isValidating: isRefreshingCandidates,
  } = useSWR<CandidatesResponse>(candidatesUrl, {
    refreshInterval: 30000, // Refresh every 30 seconds
    dedupingInterval: 2000,
    keepPreviousData: true, // keep the list on screen while a new filter loads
  });

  // Load every stage tab's first page in the background, so switching tabs is instant
  const { fetcher, cache } = useSWRConfig();
  const firstPageLoaded = candidatesData !== undefined;
  useEffect(() => {
    if (!firstPageLoaded || !fetcher) return;
    pipelineStages.forEach((stage) => {
      const url = urlFor(stage.key, 1);
      if (cache.get(url) === undefined) preload(url, fetcher);
    });
  }, [firstPageLoaded, fetcher, cache, urlFor]);

  const { data: tagsData } = useSWR<TagsResponse>("/api/tags", {
    refreshInterval: 60000, // Refresh every minute
  });

  const { data: communitiesData } = useSWR<CommunitiesResponse>("/api/communities", {
    refreshInterval: 60000,
  });

  // Extract data from SWR responses
  const candidates = candidatesData?.success ? candidatesData.data : [];
  const pagination = candidatesData?.pagination;
  const tags = tagsData?.success ? tagsData.data : [];
  const communities = communitiesData?.success ? communitiesData.data : [];

  // Stage counts cover the whole company, not just the current page
  const stageCounts = candidatesData?.stageCounts ?? {};
  const allCount = candidatesData?.allCount ?? pagination?.total ?? candidates.length;
  const matchingCount = pagination?.total ?? candidates.length;
  const filteredCandidates = candidates;

  const toggleSelect = (id: string) => {
    setSelectedCandidates((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedCandidates.length === filteredCandidates.length) {
      setSelectedCandidates([]);
    } else {
      setSelectedCandidates(filteredCandidates.map((c) => c.id));
    }
  };

  const clearAllFilters = () => {
    setActiveStage("all");
    setSelectedSource("All Sources");
    setSelectedTags([]);
    setSelectedCommunities([]);
  };

  const handleCandidateCreated = (candidateId: string) => {
    setShowAddModal(false);
    mutateCandidates(); // Refresh candidates list with SWR
    router.push(`/dashboard/candidates/${candidateId}`);
  };

  const handleExportSelected = () => {
    // Get selected candidates
    const candidatesToExport = filteredCandidates.filter((c) =>
      selectedCandidates.includes(c.id)
    );

    if (candidatesToExport.length === 0) return;

    // Headers with ALL candidate information
    const headers = [
      "ID",
      "Full Name",
      "Email",
      "Phone",
      "Location",
      "Source",
      "Current Title",
      "Current Company",
      "Experience Years",
      "Skills",
      "Tags",
      "Talent pools",
      "Applications",
      "Created At",
    ];

    const rows = candidatesToExport.map((c) => [
      c.id,
      c.fullName,
      c.email,
      c.phone || "",
      c.location || "",
      c.source ? formatSource(c.source) : "",
      c.currentTitle || "",
      c.currentCompany || "",
      c.experienceYears?.toString() || "",
      c.skills.join("; "),
      c.tags.map((t) => t.name).join("; "),
      c.communities.map((comm) => comm.name).join("; "),
      c.applications.map((app) => `${app.job.title} (${app.status})`).join("; "),
      new Date(c.createdAt).toLocaleDateString(),
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `candidates-export-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    // Clear selection after export
    setSelectedCandidates([]);
  };

  const hasActiveFilters =
    selectedSource !== "All Sources" || selectedTags.length > 0 || selectedCommunities.length > 0;

  // Bulk "Add to talent pool"
  const [poolMenuOpen, setPoolMenuOpen] = useState(false);
  const [addingToPool, setAddingToPool] = useState(false);
  const [poolNotice, setPoolNotice] = useState<string | null>(null);
  // Guest (anonymous) applicants have no candidate record, so they can't join a pool
  const selectedRealIds = selectedCandidates.filter((id) => !candidates.find((c) => c.id === id)?.isAnonymous);

  const addSelectedToPool = async (community: CommunityItem) => {
    setPoolMenuOpen(false);
    setAddingToPool(true);
    try {
      const res = await fetch(`/api/communities/${community.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateIds: selectedRealIds }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      const { added, alreadyIn } = data.data as { added: number; alreadyIn: number };
      setPoolNotice(
        `Added ${added} to ${community.name}` + (alreadyIn ? `. ${alreadyIn} ${alreadyIn === 1 ? "was" : "were"} already in it.` : ".")
      );
      setSelectedCandidates([]);
      mutateCandidates();
    } catch {
      setPoolNotice("Couldn't add them to the pool. Please try again.");
    } finally {
      setAddingToPool(false);
    }
  };

  const selectClass =
    "h-9 rounded-lg border border-line bg-white pl-3 pr-8 text-[14px] text-ink focus:outline-none focus:ring-2 focus:ring-ink/10";

  return (
    <div className="flex w-full max-w-[1240px] flex-col gap-6 px-4 py-7 sm:px-8 lg:pb-12">
      {/* Title */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.03em] text-ink">Candidates</h1>
          <p className="text-[15px] text-ink-muted">Everyone who has applied or been added, across all jobs.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="btn btn-primary"
        >
          <UserPlus className="h-4 w-4" /> Add candidate
        </button>
      </section>

      {/* Stage chips */}
      <div role="tablist" aria-label="Stage" className="flex flex-wrap gap-2">
        {pipelineStages.map((stage) => {
          const count = stage.key === "all" ? allCount : stageCounts[stage.key] || 0;
          const active = activeStage === stage.key;
          return (
            <button
              key={stage.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setCurrentPage(1);
                setActiveStage(stage.key);
              }}
              className={clsx(
                "btn h-9 gap-2 rounded-[10px]",
                active ? "btn-dark" : "btn-secondary"
              )}
            >
              {stage.label}
              <span className={clsx("font-mono text-[12px]", active ? "text-white/70" : "text-ink-muted")}>{count}</span>
            </button>
          );
        })}
      </div>

      {/* Search and filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email or skill"
            aria-label="Search candidates"
            className="h-9 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-[14px] focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10"
          />
          {isRefreshingCandidates && debouncedSearch && (
            <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-ink-soft" />
          )}
        </div>
        <Select
          aria-label="Source"
          value={selectedSource}
          onChange={setSelectedSource}
          options={sourceOptions.map((o) => ({ value: o, label: o === "All Sources" ? "Any source" : o }))}
          className={selectClass}
        />
        {communities.length > 0 && (
          <Select
            aria-label="Talent pool"
            value={selectedCommunities[0] ?? ""}
            onChange={(v) => setSelectedCommunities(v ? [v] : [])}
            options={[{ value: "", label: "Any talent pool" }, ...communities.map((c) => ({ value: c.id, label: c.name }))]}
            className={selectClass}
          />
        )}
        {tags.length > 0 && (
          <Select
            aria-label="Tag"
            value={selectedTags[0] ?? ""}
            onChange={(v) => setSelectedTags(v ? [v] : [])}
            options={[{ value: "", label: "Any tag" }, ...tags.map((t) => ({ value: t.id, label: t.name }))]}
            className={selectClass}
          />
        )}
        <Select
          aria-label="Sort"
          value={sortBy}
          onChange={(v) => setSortBy(v as SortOption)}
          options={sortOptions.map((o) => ({ value: o.value, label: o.label }))}
          className={selectClass}
        />
        {(hasActiveFilters || activeStage !== "all") && (
          <button type="button" onClick={clearAllFilters} className="h-9 px-2 text-[13.5px] font-medium text-ink-muted hover:text-ink">
            Clear
          </button>
        )}
      </div>

      {poolNotice && (
        <div role="status" className="flex items-center justify-between rounded-xl border border-line bg-white px-4 py-3 text-[14px] text-ink">
          {poolNotice}
          <button type="button" onClick={() => setPoolNotice(null)} aria-label="Dismiss" className="text-ink-muted hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Table */}
      {!candidatesData ? (
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-[62px] animate-pulse border-b border-line last:border-0" />
          ))}
        </div>
      ) : filteredCandidates.length === 0 ? (
        <div className="rounded-2xl border border-line bg-white">
          {debouncedSearch || hasActiveFilters || activeStage !== "all" ? (
            <EmptyState
              icon={Search}
              title="No one matches"
              description="Try a different search, or clear the filters to see everyone."
              actionLabel="Clear filters and search"
              onAction={() => {
                clearAllFilters();
                setSearchQuery("");
              }}
            />
          ) : (
            <EmptyState
              icon={Users}
              title="No candidates yet"
              description="Add someone yourself, or post a job and applicants will show up here."
              actionLabel="Add candidate"
              onAction={() => setShowAddModal(true)}
            />
          )}
        </div>
      ) : (
        <div className="relative overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr className="border-b border-line text-[12.5px] text-ink-muted">
                <th scope="col" className="w-12 py-3 pl-5">
                  <input
                    type="checkbox"
                    aria-label="Select all on this page"
                    checked={selectedCandidates.length > 0 && selectedCandidates.length === filteredCandidates.length}
                    onChange={toggleSelectAll}
                    className="h-4 w-4 rounded border-line text-ink focus:ring-ink/20"
                  />
                </th>
                <th scope="col" className="px-3 py-3 font-medium">Candidate</th>
                <th scope="col" className="px-3 py-3 font-medium">Applied to</th>
                <th scope="col" className="px-3 py-3 font-medium">Talent pools</th>
                <th scope="col" className="px-3 py-3 font-medium">Added by</th>
                <th scope="col" className="px-5 py-3 font-medium">Added</th>
              </tr>
            </thead>
            <tbody className="motion-stagger">
              {filteredCandidates.map((candidate) => {
                const isAnonymous = !!candidate.isAnonymous;
                const href =
                  isAnonymous && candidate.applications[0]
                    ? `/dashboard/jobs/${candidate.applications[0].job.id}/applications/${candidate.applications[0].id}`
                    : `/dashboard/candidates/${candidate.id}`;
                const subtitle =
                  [candidate.currentTitle, candidate.currentCompany].filter(Boolean).join(" at ") ||
                  candidate.location ||
                  candidate.email;
                const selected = selectedCandidates.includes(candidate.id);
                return (
                  <tr key={candidate.id} className={clsx("border-b border-line last:border-0", selected ? "bg-surface" : "hover:bg-surface/50")}>
                    <td className="py-3.5 pl-5">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSelect(candidate.id)}
                        aria-label={`Select ${candidate.fullName}`}
                        className="h-4 w-4 rounded border-line text-ink focus:ring-ink/20"
                      />
                    </td>
                    <td className="px-3 py-3.5">
                      <Link href={href} className="group flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-[12px] font-semibold text-white">
                          {getInitials(candidate.fullName)}
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-[14.5px] font-medium text-ink group-hover:underline">{candidate.fullName}</span>
                          <span className="truncate text-[12.5px] text-ink-muted">{subtitle}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3.5">
                      {candidate.applications.length === 0 ? (
                        <span className="text-[13px] text-ink-soft">Not applied</span>
                      ) : (
                        <div className="flex flex-col gap-1">
                          {candidate.applications.slice(0, 2).map((app) => (
                            <span key={app.id} className="flex items-center gap-2">
                              <Link href={`/dashboard/jobs/${app.job.id}`} className="truncate text-[13.5px] text-ink hover:underline">
                                {app.job.title}
                              </Link>
                              <StagePill status={app.status} />
                            </span>
                          ))}
                          {candidate.applications.length > 2 && (
                            <span className="text-[12px] text-ink-muted">+{candidate.applications.length - 2} more</span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      {candidate.communities.length === 0 ? (
                        <span className="text-[13px] text-ink-soft">None</span>
                      ) : (
                        <span className="flex flex-wrap gap-1">
                          {candidate.communities.map((c) => (
                            <span key={c.id} className="rounded-full bg-surface px-2 py-0.5 text-[12px] text-ink">
                              {c.name}
                            </span>
                          ))}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      {candidate.addedBy ? (
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-[13.5px] text-ink">{candidate.addedBy.fullName}</span>
                          <span className="text-[12px] text-ink-muted">{roleLabels[candidate.addedBy.role] ?? "Team member"}</span>
                        </span>
                      ) : (
                        <span className="flex flex-col">
                          <span className="text-[13.5px] text-ink">Careers site</span>
                          <span className="text-[12px] text-ink-muted">{isAnonymous ? "Applied as guest" : "Applied themselves"}</span>
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-[13.5px] text-ink-muted">
                      {new Date(candidate.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-[13.5px] text-ink-muted">
          <span>
            {matchingCount} {matchingCount === 1 ? "candidate" : "candidates"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!pagination.hasPrev}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="btn btn-secondary btn-sm"
            >
              Previous
            </button>
            Page {pagination.page} of {pagination.totalPages}
            <button
              type="button"
              disabled={!pagination.hasNext}
              onClick={() => setCurrentPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="btn btn-secondary btn-sm"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Bulk action bar */}
      {selectedCandidates.length > 0 && (
        <div className="fixed inset-x-0 bottom-6 z-40 flex justify-center px-4">
          <div className="flex items-center gap-2 rounded-2xl bg-ink py-2 pl-5 pr-2 text-white shadow-modal">
            <span className="mr-2 text-[14px] font-medium">{selectedCandidates.length} selected</span>
            <div className="relative">
              <button
                type="button"
                disabled={addingToPool || selectedRealIds.length === 0}
                onClick={() => setPoolMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={poolMenuOpen}
                className="btn btn-secondary"
              >
                {addingToPool ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
                Add to talent pool
              </button>
              {poolMenuOpen && (
                <div role="menu" className="absolute bottom-full left-0 mb-2 w-60 rounded-xl border border-line bg-white p-1 text-ink shadow-card">
                  {communities.length === 0 ? (
                    <Link href="/dashboard/communities" className="block rounded-lg px-3 py-2 text-[14px] hover:bg-surface">
                      Create a talent pool first
                    </Link>
                  ) : (
                    communities.map((c) => (
                      <button
                        key={c.id}
                        role="menuitem"
                        type="button"
                        onClick={() => addSelectedToPool(c)}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[14px] hover:bg-surface"
                      >
                        {c.name}
                        <span className="font-mono text-[12px] text-ink-muted">{c.memberCount}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleExportSelected}
              className="btn btn-ghost"
            >
              <Download className="h-4 w-4" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => setSelectedCandidates([])}
              aria-label="Clear selection"
              className="btn btn-ghost btn-icon"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <AddCandidateModal isOpen={showAddModal} onClose={() => setShowAddModal(false)} onSuccess={handleCandidateCreated} />
    </div>
  );
}

export default function CandidatesClient() {
  return (
    <Suspense>
      <CandidatesContent />
    </Suspense>
  );
}
