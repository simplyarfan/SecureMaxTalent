"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import useSWR from "swr";
import {
  Search,
  ChevronDown,
  ChevronRight,
  MapPin,
  X,
  Download,
  UserPlus,
  Tag,
  Users,
  Briefcase,
  Filter,
  Loader2,
  ArrowUpDown,
} from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { CandidateRowSkeleton } from "@/components/ui/Skeleton";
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
  { key: "all", label: "All Candidates" },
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

// Colours for the small stage pill shown next to each application
const stageStyles: Record<string, { label: string; className: string }> = {
  NEW: { label: "New", className: "bg-sky-50 text-sky-700" },
  SCREENING: { label: "Screening", className: "bg-blue-50 text-blue-700" },
  INTERVIEW: { label: "Interview", className: "bg-violet-50 text-violet-700" },
  OFFER: { label: "Offer", className: "bg-amber-50 text-amber-700" },
  HIRED: { label: "Hired", className: "bg-emerald-50 text-emerald-700" },
  REJECTED: { label: "Rejected", className: "bg-red-50 text-red-700" },
  WITHDRAWN: { label: "Withdrawn", className: "bg-gray-100 text-gray-600" },
};

function StagePill({ status }: { status: string }) {
  const style = stageStyles[status] ?? { label: status, className: "bg-gray-100 text-gray-600" };
  return (
    <span className={clsx("inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium", style.className)}>
      {style.label}
    </span>
  );
}

import { avatarColors, getAvatarColor, getInitials } from "@/lib/shared-utils";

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

  // Sidebar collapse states - collapsed by default
  const [showPipeline, setShowPipeline] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const [showTagsSection, setShowTagsSection] = useState(false);
  const [showCommunitiesSection, setShowCommunitiesSection] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  // Filters are collapsed behind a toggle on small screens
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_LIMIT = 20;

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
  const candidatesParams = new URLSearchParams();
  candidatesParams.set("page", String(currentPage));
  candidatesParams.set("limit", String(PAGE_LIMIT));
  if (debouncedSearch) candidatesParams.set("search", debouncedSearch);
  if (activeStage !== "all") candidatesParams.set("stage", activeStage);
  const origin = sourceToOrigin[selectedSource];
  if (origin) candidatesParams.set("origin", origin);
  if (selectedTagsKey) candidatesParams.set("tags", selectedTagsKey);
  if (selectedCommunitiesKey) candidatesParams.set("communities", selectedCommunitiesKey);
  if (sortBy !== "newest") candidatesParams.set("sort", sortBy);
  const candidatesUrl = `/api/candidates?${candidatesParams.toString()}`;

  const {
    data: candidatesData,
    mutate: mutateCandidates,
    isValidating: isRefreshingCandidates,
  } = useSWR<CandidatesResponse>(candidatesUrl, {
    refreshInterval: 30000, // Refresh every 30 seconds
    dedupingInterval: 2000,
    keepPreviousData: true, // keep the list on screen while a new filter loads
  });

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

  const toggleTag = (tagId: string) => {
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((t) => t !== tagId) : [...prev, tagId]
    );
  };

  const toggleCommunity = (communityId: string) => {
    setSelectedCommunities((prev) =>
      prev.includes(communityId)
        ? prev.filter((c) => c !== communityId)
        : [...prev, communityId]
    );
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
      "Communities",
      "Applications",
      "Created At",
    ];

    const rows = candidatesToExport.map((c) => [
      c.id,
      c.fullName,
      c.email,
      c.phone || "",
      c.location || "",
      c.source || "",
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
    activeStage !== "all" ||
    selectedSource !== "All Sources" ||
    selectedTags.length > 0 ||
    selectedCommunities.length > 0;


  return (
    <div className="flex min-h-[calc(100vh-56px)] flex-col md:flex-row">
      {/* Left Sidebar - Filters (collapsible on small screens) */}
      <aside className="w-full flex-shrink-0 border-b border-gray-200 bg-gray-50 md:w-64 md:overflow-y-auto md:border-b-0 md:border-r">
        <div className="p-4">
          {/* Sidebar Header */}
          <div className={clsx("flex items-center justify-between", showMobileFilters ? "mb-4" : "mb-0 md:mb-4")}>
            <button
              type="button"
              onClick={() => setShowMobileFilters((open) => !open)}
              className="flex items-center gap-2 text-sm font-semibold text-gray-800 md:pointer-events-none"
              aria-expanded={showMobileFilters}
              aria-controls="candidate-filters"
            >
              <Filter className="h-4 w-4 text-gray-500 md:hidden" />
              Filters
              {hasActiveFilters && (
                <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-white md:hidden">On</span>
              )}
              <ChevronDown
                className={clsx("h-4 w-4 text-gray-500 transition-transform md:hidden", showMobileFilters && "rotate-180")}
              />
            </button>
            {hasActiveFilters && (
              <button
                onClick={clearAllFilters}
                className="text-xs text-primary hover:underline"
              >
                Clear all
              </button>
            )}
          </div>

          <div id="candidate-filters" className={clsx(showMobileFilters ? "block" : "hidden", "md:block")}>
          {/* Pipeline Section */}
          <div className="mb-4">
            <button
              onClick={() => setShowPipeline(!showPipeline)}
              className="flex items-center justify-between w-full py-2 text-sm font-medium text-gray-700"
            >
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-gray-500" />
                Pipeline Stage
              </div>
              {showPipeline ? (
                <ChevronDown className="w-4 h-4 text-gray-500" />
              ) : (
                <ChevronRight className="w-4 h-4 text-gray-500" />
              )}
            </button>
            {showPipeline && (
              <div className="mt-2 space-y-1">
                {pipelineStages.map((stage) => {
                  const count =
                    stage.key === "all"
                      ? allCount
                      : stageCounts[stage.key] || 0;
                  return (
                    <button
                      key={stage.key}
                      onClick={() => setActiveStage(stage.key)}
                      className={clsx(
                        "w-full flex items-center justify-between px-3 py-2 text-sm rounded-md transition-colors",
                        activeStage === stage.key
                          ? "bg-primary/10 text-primary font-medium"
                          : "text-gray-500 hover:bg-gray-100"
                      )}
                    >
                      <span>{stage.label}</span>
                      <span
                        className={clsx(
                          "text-xs px-2 py-0.5 rounded-full",
                          activeStage === stage.key
                            ? "bg-primary/20 text-primary"
                            : "bg-gray-200 text-gray-500"
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Source Section */}
          <div className="mb-4">
            <button
              onClick={() => setShowSources(!showSources)}
              className="flex items-center justify-between w-full py-2 text-sm font-medium text-gray-700"
            >
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-gray-500" />
                Source
              </div>
              {showSources ? (
                <ChevronDown className="w-4 h-4 text-gray-500" />
              ) : (
                <ChevronRight className="w-4 h-4 text-gray-500" />
              )}
            </button>
            {showSources && (
              <div className="mt-2 space-y-1">
                {sourceOptions.map((source) => (
                  <button
                    key={source}
                    onClick={() => setSelectedSource(source)}
                    className={clsx(
                      "w-full text-left px-3 py-2 text-sm rounded-md transition-colors",
                      selectedSource === source
                        ? "bg-primary/10 text-primary font-medium"
                        : "text-gray-500 hover:bg-gray-100"
                    )}
                  >
                    {source}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tags Section */}
          <div className="mb-4">
            <button
              onClick={() => setShowTagsSection(!showTagsSection)}
              className="flex items-center justify-between w-full py-2 text-sm font-medium text-gray-700"
            >
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-gray-500" />
                Tags
              </div>
              {showTagsSection ? (
                <ChevronDown className="w-4 h-4 text-gray-500" />
              ) : (
                <ChevronRight className="w-4 h-4 text-gray-500" />
              )}
            </button>
            {showTagsSection && (
              <div className="mt-2 space-y-1">
                {tags.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-gray-400">No tags available</p>
                ) : (
                  tags.map((tag) => (
                    <button
                      key={tag.id}
                      onClick={() => toggleTag(tag.id)}
                      className={clsx(
                        "w-full flex items-center justify-between px-3 py-2 text-sm rounded-md transition-colors",
                        selectedTags.includes(tag.id)
                          ? "bg-primary/10"
                          : "hover:bg-gray-100"
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: tag.color }}
                        />
                        <span
                          className={clsx(
                            selectedTags.includes(tag.id)
                              ? "text-primary font-medium"
                              : "text-gray-500"
                          )}
                        >
                          {tag.name}
                        </span>
                      </div>
                      <span className="text-xs text-gray-400">{tag.candidateCount}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Communities Section */}
          <div className="mb-4">
            <button
              onClick={() => setShowCommunitiesSection(!showCommunitiesSection)}
              className="flex items-center justify-between w-full py-2 text-sm font-medium text-gray-700"
            >
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-gray-500" />
                Communities
              </div>
              {showCommunitiesSection ? (
                <ChevronDown className="w-4 h-4 text-gray-500" />
              ) : (
                <ChevronRight className="w-4 h-4 text-gray-500" />
              )}
            </button>
            {showCommunitiesSection && (
              <div className="mt-2 space-y-1">
                {communities.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-gray-400">No communities available</p>
                ) : (
                  communities.map((community) => (
                    <button
                      key={community.id}
                      onClick={() => toggleCommunity(community.id)}
                      className={clsx(
                        "w-full flex items-center justify-between px-3 py-2 text-sm rounded-md transition-colors",
                        selectedCommunities.includes(community.id)
                          ? "bg-primary/10"
                          : "hover:bg-gray-100"
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: community.color }}
                        />
                        <span
                          className={clsx(
                            selectedCommunities.includes(community.id)
                              ? "text-primary font-medium"
                              : "text-gray-500"
                          )}
                        >
                          {community.name}
                        </span>
                      </div>
                      <span className="text-xs text-gray-400">{community.memberCount}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 overflow-y-auto bg-white p-4 sm:p-6">
        {/* Header */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-gray-800">All Candidates</h1>
            <p className="text-sm text-gray-500 mt-1">
              {matchingCount === allCount
                ? `${allCount} ${allCount === 1 ? "candidate" : "candidates"}`
                : `${matchingCount} of ${allCount} candidates match`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {selectedCandidates.length > 0 && (
              <button
                onClick={handleExportSelected}
                className="flex items-center gap-2 px-4 py-2 bg-gray-800 text-white text-sm font-medium rounded-lg hover:bg-gray-700 transition-colors"
              >
                <Download className="w-4 h-4" />
                Export ({selectedCandidates.length})
              </button>
            )}
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              Add Candidate
            </button>
          </div>
        </div>

        {/* Search and sort */}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-0 flex-1 basis-64 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name or email"
              aria-label="Search candidates by name or email"
              className="w-full h-10 pl-10 pr-9 rounded-lg border border-gray-200 text-sm placeholder:text-gray-400 focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none transition-all"
            />
            {isRefreshingCandidates && candidatesData && (
              <Loader2
                className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-gray-400"
                aria-label="Updating results"
              />
            )}
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-500">
            <ArrowUpDown className="w-4 h-4" aria-hidden="true" />
            <span className="sr-only">Sort candidates</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-10 rounded-lg border border-gray-200 bg-white pl-3 pr-8 text-sm text-gray-700 focus:border-ink focus:ring-2 focus:ring-ink/10 outline-none"
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Active Filters Pills */}
        {hasActiveFilters && (
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            {activeStage !== "all" && (
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 text-blue-800 text-sm rounded-full">
                Stage: {pipelineStages.find((s) => s.key === activeStage)?.label}
                <button onClick={() => setActiveStage("all")} className="ml-1">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {selectedSource !== "All Sources" && (
              <span className="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 text-blue-800 text-sm rounded-full">
                Source: {selectedSource}
                <button onClick={() => setSelectedSource("All Sources")} className="ml-1">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {selectedTags.map((tagId) => {
              const tag = tags.find((t) => t.id === tagId);
              return tag ? (
                <span
                  key={tagId}
                  className="inline-flex items-center gap-1 px-3 py-1 text-sm rounded-full text-white"
                  style={{ backgroundColor: tag.color }}
                >
                  {tag.name}
                  <button onClick={() => toggleTag(tagId)} className="ml-1">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ) : null;
            })}
            {selectedCommunities.map((communityId) => {
              const community = communities.find((c) => c.id === communityId);
              return community ? (
                <span
                  key={communityId}
                  className="inline-flex items-center gap-1 px-3 py-1 text-sm rounded-full text-white"
                  style={{ backgroundColor: community.color }}
                >
                  {community.name}
                  <button onClick={() => toggleCommunity(communityId)} className="ml-1">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ) : null;
            })}
          </div>
        )}

        {/* Candidates Table */}
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="w-12 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={
                      selectedCandidates.length === filteredCandidates.length &&
                      filteredCandidates.length > 0
                    }
                    onChange={toggleSelectAll}
                    aria-label="Select all candidates"
                    className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Candidate
                </th>
                <th className="hidden lg:table-cell text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Email
                </th>
                <th className="hidden md:table-cell text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Applied To
                </th>
                <th className="hidden lg:table-cell text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Source
                </th>
                <th className="hidden xl:table-cell text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Tags
                </th>
                <th className="w-12 px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {!candidatesData ? (
                // Skeleton loading state
                <>
                  <CandidateRowSkeleton />
                  <CandidateRowSkeleton />
                  <CandidateRowSkeleton />
                  <CandidateRowSkeleton />
                  <CandidateRowSkeleton />
                </>
              ) : filteredCandidates.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    {/* Narrowed by filters or search, vs. a company with no candidates at all */}
                    {hasActiveFilters || debouncedSearch ? (
                      <EmptyState
                        icon={Users}
                        title="No candidates match"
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
                        description="Add your first candidate, or share a job on the careers site to start receiving applications."
                        actionLabel="Add candidate"
                        onAction={() => setShowAddModal(true)}
                        actionIcon={UserPlus}
                      />
                    )}
                  </td>
                </tr>
              ) : (
                filteredCandidates.map((candidate) => {
                  // Check if candidate is anonymous (guest applicant)
                  const isAnonymous = candidate.isAnonymous || candidate.id.startsWith("guest_");

                  return (
                  <tr
                      key={candidate.id}
                      className="border-b border-gray-200 hover:bg-gray-50 transition-colors"
                    >
                      <td className="px-4 py-4">
                        <input
                          type="checkbox"
                          checked={selectedCandidates.includes(candidate.id)}
                          onChange={() => toggleSelect(candidate.id)}
                          aria-label={`Select ${candidate.fullName}`}
                          className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary"
                        />
                      </td>
                      <td className="px-4 py-4">
                        <Link
                          href={
                            isAnonymous && candidate.applications[0]
                              ? `/dashboard/jobs/${candidate.applications[0].job.id}/applications/${candidate.applications[0].id}`
                              : `/dashboard/candidates/${candidate.id}`
                          }
                          className="flex items-center gap-3"
                        >
                          <div
                            className={clsx(
                              "w-10 h-10 rounded-full text-white flex items-center justify-center text-sm font-semibold flex-shrink-0",
                              !candidate.accountId ? "bg-amber-700" : getAvatarColor(candidate.id)
                            )}
                          >
                            {getInitials(candidate.fullName)}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-gray-800 hover:text-primary truncate">
                              {candidate.fullName}
                            </p>
                            <p className="text-xs text-gray-500 truncate flex items-center gap-1">
                              <MapPin className="w-3 h-3 flex-shrink-0" />
                              {candidate.location || "Location not specified"}
                            </p>
                            {/* On small screens the Applied To column is hidden, so show the latest here */}
                            {candidate.applications[0] && (
                              <p className="mt-1 flex items-center gap-2 text-xs text-gray-500 md:hidden">
                                <span className="truncate">{candidate.applications[0].job.title}</span>
                                <StagePill status={candidate.applications[0].status} />
                              </p>
                            )}
                          </div>
                        </Link>
                      </td>
                      <td className="hidden px-4 py-4 lg:table-cell">
                        <span className="text-sm text-gray-500">
                          {candidate.email}
                        </span>
                      </td>
                      <td className="hidden px-4 py-4 md:table-cell">
                        {candidate.applications.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            {candidate.applications.slice(0, 2).map((app) => (
                              <div key={app.id} className="flex items-center gap-2">
                                <Link
                                  href={`/dashboard/jobs/${app.job.id}`}
                                  className="truncate text-sm text-blue-600 hover:underline"
                                >
                                  {app.job.title}
                                </Link>
                                <StagePill status={app.status} />
                              </div>
                            ))}
                            {candidate.applications.length > 2 && (
                              <span className="text-xs text-gray-400">
                                +{candidate.applications.length - 2} more
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-sm text-gray-400">No application</span>
                        )}
                      </td>
                      <td className="hidden px-4 py-4 lg:table-cell">
                        <div className="flex flex-col gap-1">
                          {/* Source: Careers Portal or Recruiter: [name] */}
                          <span className="text-sm text-gray-500">
                            {candidate.addedBy
                              ? `Added by ${candidate.addedBy.fullName}`
                              : "Careers site"}
                          </span>
                          {/* Registration status: based on accountId */}
                          {candidate.accountId ? (
                            <span className="inline-flex items-center w-fit px-2 py-0.5 rounded-full text-[10px] font-medium bg-green-100 text-green-700">
                              Registered
                            </span>
                          ) : (
                            <span className="inline-flex items-center w-fit px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-700">
                              Unregistered
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="hidden px-4 py-4 xl:table-cell">
                        <div className="flex items-center gap-1 flex-wrap">
                          {candidate.tags.slice(0, 2).map((tag) => (
                            <span
                              key={tag.id}
                              className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium text-white"
                              style={{ backgroundColor: tag.color }}
                            >
                              {tag.name}
                            </span>
                          ))}
                          {candidate.tags.length > 2 && (
                            <span className="text-xs text-gray-500">
                              +{candidate.tags.length - 2}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
            <div className="text-sm text-gray-500">
              Showing {((pagination.page - 1) * pagination.limit) + 1} to{" "}
              {Math.min(pagination.page * pagination.limit, pagination.total)} of{" "}
              {pagination.total} candidates
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={!pagination.hasPrev}
                className="px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="text-sm text-gray-500">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(pagination.totalPages, p + 1))}
                disabled={!pagination.hasNext}
                className="px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Add Candidate Modal */}
      <AddCandidateModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={handleCandidateCreated}
      />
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
