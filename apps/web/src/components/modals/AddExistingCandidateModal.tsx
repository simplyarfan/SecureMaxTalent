"use client";

import { useState, useEffect, useRef } from "react";
import { X, Search, Loader2, User, MapPin, Briefcase, Check } from "lucide-react";
import { clsx } from "clsx";
import useSWR from "swr";

interface Candidate {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  avatarUrl?: string;
  currentTitle?: string;
  currentCompany?: string;
  skills?: string[];
}

interface CandidatesResponse {
  success: boolean;
  data: Candidate[];
  error?: string;
}

interface AddExistingCandidateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  jobId: string;
  existingCandidateIds?: string[]; // IDs of candidates already applied to this job
}

const fetcher = (url: string) => fetch(url).then((res) => res.json());

const avatarColors = [
  "bg-[#6366F1]",
  "bg-[#EC4899]",
  "bg-[#F97316]",
  "bg-[#8B5CF6]",
  "bg-[#3B82F6]",
  "bg-[#059669]",
  "bg-[#DC2626]",
  "bg-[#0891B2]",
];

// Custom hook for debouncing
function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(timer);
    };
  }, [value, delay]);

  return debouncedValue;
}

export default function AddExistingCandidateModal({
  isOpen,
  onClose,
  onSuccess,
  jobId,
  existingCandidateIds = [],
}: AddExistingCandidateModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Debounce search query by 300ms for real-time search
  const debouncedSearchQuery = useDebounce(searchQuery, 300);
  const isTyping = searchQuery !== debouncedSearchQuery;

  // Fetch candidates with debounced query
  const { data: candidatesData, isLoading } = useSWR<CandidatesResponse>(
    isOpen ? `/api/candidates?search=${encodeURIComponent(debouncedSearchQuery)}` : null,
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 300 }
  );

  const candidates = candidatesData?.success ? candidatesData.data : [];

  // Filter out candidates who already applied
  const availableCandidates = candidates.filter(
    (c) => !existingCandidateIds.includes(c.id)
  );

  // Reset on close and focus on open
  useEffect(() => {
    if (!isOpen) {
      setSearchQuery("");
      setSelectedCandidateId(null);
      setError(null);
    } else {
      // Focus the input when modal opens
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  const getInitials = (fullName: string) => {
    if (!fullName) return "??";
    const parts = fullName.trim().split(" ");
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
  };

  const getAvatarColor = (id: string) => {
    const hash = id.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return avatarColors[hash % avatarColors.length];
  };

  const handleSubmit = async () => {
    if (!selectedCandidateId) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch(`/api/jobs/${jobId}/applicants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateId: selectedCandidateId,
          source: "RECRUITER",
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to add candidate to job");
      }

      onSuccess();
      onClose();
    } catch (err) {
      console.error("Error adding candidate:", err);
      setError(err instanceof Error ? err.message : "Failed to add candidate");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E7EB]">
          <h2 className="text-lg font-semibold text-[#1F2937]">Add Candidate to Pipeline</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-[#F3F4F6] rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-[#6B7280]" />
          </button>
        </div>

        {/* Search */}
        <div className="px-6 py-4 border-b border-[#E5E7EB]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search candidates by name or email..."
              className="w-full h-10 pl-10 pr-3 rounded-lg border border-[#E5E7EB] text-sm placeholder:text-[#9CA3AF] focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
            />
            {isTyping && (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary animate-spin" />
            )}
          </div>
          {!isLoading && !isTyping && debouncedSearchQuery && (
            <p className="text-xs text-[#6B7280] mt-2">
              Found {availableCandidates.length} candidate{availableCandidates.length !== 1 ? "s" : ""}
              {existingCandidateIds.length > 0 && ` (${existingCandidateIds.length} already in pipeline)`}
            </p>
          )}
        </div>

        {/* Candidates List */}
        <div className="flex-1 overflow-y-auto p-4">
          {isLoading || isTyping ? (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 className="w-8 h-8 text-primary animate-spin mb-2" />
              <p className="text-sm text-[#6B7280]">
                {isTyping ? "Searching..." : "Loading candidates..."}
              </p>
            </div>
          ) : availableCandidates.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <User className="w-12 h-12 text-[#D1D5DB] mb-3" />
              <p className="text-sm font-medium text-[#1F2937] mb-1">No candidates found</p>
              <p className="text-xs text-[#6B7280]">
                {searchQuery
                  ? "Try a different search term"
                  : "All candidates are already in this pipeline"}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {availableCandidates.map((candidate) => (
                <button
                  key={candidate.id}
                  onClick={() => setSelectedCandidateId(candidate.id)}
                  className={clsx(
                    "w-full flex items-center gap-3 p-3 rounded-lg border transition-all text-left",
                    selectedCandidateId === candidate.id
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-[#E5E7EB] hover:border-[#D1D5DB] hover:bg-[#F9FAFB]"
                  )}
                >
                  {/* Avatar */}
                  <div
                    className={clsx(
                      "w-10 h-10 rounded-full text-white flex items-center justify-center text-sm font-semibold flex-shrink-0",
                      getAvatarColor(candidate.id)
                    )}
                  >
                    {getInitials(candidate.fullName)}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#1F2937] truncate">
                      {candidate.fullName}
                    </p>
                    <div className="flex items-center gap-3 text-xs text-[#6B7280]">
                      {candidate.currentTitle && (
                        <span className="flex items-center gap-1 truncate">
                          <Briefcase className="w-3 h-3" />
                          {candidate.currentTitle}
                        </span>
                      )}
                      {candidate.location && (
                        <span className="flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3" />
                          {candidate.location.split(",")[0]}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Selected Check */}
                  {selectedCandidateId === candidate.id && (
                    <Check className="w-5 h-5 text-primary flex-shrink-0" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="px-6 py-3 bg-red-50 border-t border-red-200">
            <p className="text-sm text-red-600">{error}</p>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#E5E7EB]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#6B7280] hover:text-[#1F2937] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={!selectedCandidateId || submitting}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Adding...
              </>
            ) : (
              "Add to Pipeline"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
