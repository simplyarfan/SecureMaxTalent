"use client";

import { useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import useSWR from "swr";
import {
  Search,
  Plus,
  Users,
  MoreVertical,
  Trash2,
  Edit2,
  UserPlus,
  X,
  Loader2,
  Check,
  UserMinus,
} from "lucide-react";
import { CommunityCardSkeleton } from "@/components/ui/Skeleton";

interface Candidate {
  id: string;
  fullName: string;
  email: string;
  currentTitle: string | null;
  location: string | null;
}

interface Community {
  id: string;
  name: string;
  description: string | null;
  color: string;
  memberCount: number;
  candidates: Candidate[];
  createdAt: string;
}

interface CommunitiesResponse {
  success: boolean;
  data: Community[];
}

interface CandidatesResponse {
  success: boolean;
  data: Candidate[];
}

export default function CommunitiesPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedCommunity, setSelectedCommunity] = useState<Community | null>(null);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [activeMenu, setActiveMenu] = useState<string | null>(null);

  // Form state for creating community
  const [newCommunity, setNewCommunity] = useState({
    name: "",
    description: "",
    color: "#3B82F6",
  });
  const [creating, setCreating] = useState(false);

  // State for adding members
  const [candidateSearchQuery, setCandidateSearchQuery] = useState("");
  const [addingMember, setAddingMember] = useState(false);
  const [removingMember, setRemovingMember] = useState<string | null>(null);

  // SWR for instant data fetching with caching
  const { data: communitiesData, mutate: mutateCommunities } = useSWR<CommunitiesResponse>(
    "/api/communities",
    {
      revalidateOnFocus: true,
      dedupingInterval: 2000,
    }
  );

  const { data: candidatesData } = useSWR<CandidatesResponse>("/api/candidates", {
    revalidateOnFocus: false,
    dedupingInterval: 30000,
  });

  const communities = communitiesData?.success ? communitiesData.data : [];
  const allCandidates = candidatesData?.success ? candidatesData.data : [];

  const handleAddMember = async (candidateId: string) => {
    if (!selectedCommunity) return;
    setAddingMember(true);
    try {
      const response = await fetch(`/api/communities/${selectedCommunity.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId }),
      });
      const data = await response.json();
      if (data.success) {
        // Refresh communities to update member list
        await mutateCommunities();
        // Update selected community with new member
        const updatedCommunity = communities.find((c) => c.id === selectedCommunity.id);
        if (updatedCommunity) {
          const candidateToAdd = allCandidates.find((c) => c.id === candidateId);
          if (candidateToAdd) {
            setSelectedCommunity({
              ...selectedCommunity,
              candidates: [...selectedCommunity.candidates, candidateToAdd],
              memberCount: selectedCommunity.memberCount + 1,
            });
          }
        }
        setCandidateSearchQuery("");
      } else {
        alert(data.error || "Failed to add member");
      }
    } catch (error) {
      console.error("Error adding member:", error);
      alert("Failed to add member");
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (candidateId: string) => {
    if (!selectedCommunity) return;
    setRemovingMember(candidateId);
    try {
      const response = await fetch(
        `/api/communities/${selectedCommunity.id}/members?candidateId=${candidateId}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (data.success) {
        // Update selected community
        setSelectedCommunity({
          ...selectedCommunity,
          candidates: selectedCommunity.candidates.filter((c) => c.id !== candidateId),
          memberCount: selectedCommunity.memberCount - 1,
        });
        // Refresh communities
        await mutateCommunities();
      }
    } catch (error) {
      console.error("Error removing member:", error);
    } finally {
      setRemovingMember(null);
    }
  };

  const handleCreateCommunity = async () => {
    if (!newCommunity.name.trim()) return;
    setCreating(true);
    try {
      const response = await fetch("/api/communities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newCommunity),
      });
      const data = await response.json();
      if (data.success) {
        await mutateCommunities();
        setShowCreateModal(false);
        setNewCommunity({ name: "", description: "", color: "#3B82F6" });
      }
    } catch (error) {
      console.error("Error creating community:", error);
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteCommunity = async (id: string) => {
    try {
      const response = await fetch(`/api/communities/${id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (data.success) {
        await mutateCommunities();
      }
    } catch (error) {
      console.error("Error deleting community:", error);
    }
    setActiveMenu(null);
  };

  const filteredCommunities = communities.filter((community) =>
    community.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const colorOptions = [
    "#3B82F6", // Blue
    "#10B981", // Green
    "#8B5CF6", // Purple
    "#F59E0B", // Amber
    "#EF4444", // Red
    "#EC4899", // Pink
    "#06B6D4", // Cyan
    "#84CC16", // Lime
  ];

  // Show skeleton while loading
  if (!communitiesData) {
    return (
      <div className="p-6 bg-white min-h-[calc(100vh-56px)]">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-semibold text-[#1F2937]">Communities</h1>
            <p className="text-sm text-[#6B7280] mt-1">
              Organize candidates into talent pools for easier management
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <CommunityCardSkeleton />
          <CommunityCardSkeleton />
          <CommunityCardSkeleton />
          <CommunityCardSkeleton />
          <CommunityCardSkeleton />
          <CommunityCardSkeleton />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 bg-white min-h-[calc(100vh-56px)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold text-[#1F2937]">Communities</h1>
          <p className="text-sm text-[#6B7280] mt-1">
            Organize candidates into talent pools for easier management
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
        >
          <Plus className="w-4 h-4" />
          Create Community
        </button>
      </div>

      {/* Search */}
      <div className="mb-6">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search communities..."
            className="w-full h-10 pl-10 pr-3 rounded-md border border-[#E5E7EB] text-sm placeholder:text-[#9CA3AF] focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
          />
        </div>
      </div>

      {/* Communities Grid */}
      {filteredCommunities.length === 0 ? (
        <div className="text-center py-12">
          <Users className="w-12 h-12 text-[#D1D5DB] mx-auto mb-4" />
          <h3 className="text-lg font-medium text-[#1F2937] mb-2">No communities yet</h3>
          <p className="text-sm text-[#6B7280] mb-4">
            Create your first community to start organizing candidates
          </p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create Community
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCommunities.map((community) => (
            <div
              key={community.id}
              className="border border-[#E5E7EB] rounded-lg p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center"
                    style={{ backgroundColor: `${community.color}20` }}
                  >
                    <Users className="w-5 h-5" style={{ color: community.color }} />
                  </div>
                  <div>
                    <h3 className="font-medium text-[#1F2937]">{community.name}</h3>
                    <p className="text-xs text-[#6B7280]">
                      {community.memberCount} member{community.memberCount !== 1 ? "s" : ""}
                    </p>
                  </div>
                </div>
                <div className="relative">
                  <button
                    onClick={() => setActiveMenu(activeMenu === community.id ? null : community.id)}
                    className="p-1.5 rounded hover:bg-[#F3F4F6] text-[#6B7280]"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {activeMenu === community.id && (
                    <div className="absolute right-0 top-full mt-1 w-40 bg-white border border-[#E5E7EB] rounded-lg shadow-lg z-10">
                      <button
                        onClick={() => {
                          setSelectedCommunity(community);
                          setShowMembersModal(true);
                          setActiveMenu(null);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[#1F2937] hover:bg-[#F3F4F6]"
                      >
                        <UserPlus className="w-4 h-4" />
                        View Members
                      </button>
                      <button
                        onClick={() => handleDeleteCommunity(community.id)}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[#DC2626] hover:bg-[#FEE2E2]"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {community.description && (
                <p className="text-sm text-[#6B7280] mb-3 line-clamp-2">
                  {community.description}
                </p>
              )}
              {/* Member avatars */}
              {community.candidates.length > 0 && (
                <div className="flex items-center">
                  <div className="flex -space-x-2">
                    {community.candidates.slice(0, 4).map((candidate, idx) => (
                      <div
                        key={candidate.id}
                        className="w-8 h-8 rounded-full bg-[#E5E7EB] border-2 border-white flex items-center justify-center text-xs font-medium text-[#6B7280]"
                        title={candidate.fullName}
                      >
                        {candidate.fullName
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .toUpperCase()
                          .slice(0, 2)}
                      </div>
                    ))}
                    {community.memberCount > 4 && (
                      <div className="w-8 h-8 rounded-full bg-[#F3F4F6] border-2 border-white flex items-center justify-center text-xs font-medium text-[#6B7280]">
                        +{community.memberCount - 4}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      setSelectedCommunity(community);
                      setShowMembersModal(true);
                    }}
                    className="ml-2 text-xs text-primary hover:underline"
                  >
                    View all
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create Community Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#1F2937]">Create Community</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded hover:bg-[#F3F4F6] text-[#6B7280]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1">
                  Name *
                </label>
                <input
                  type="text"
                  value={newCommunity.name}
                  onChange={(e) => setNewCommunity({ ...newCommunity, name: e.target.value })}
                  placeholder="e.g., Tech Talent Pool"
                  className="w-full h-10 px-3 rounded-md border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#374151] mb-1">
                  Description
                </label>
                <textarea
                  value={newCommunity.description}
                  onChange={(e) => setNewCommunity({ ...newCommunity, description: e.target.value })}
                  placeholder="Describe the purpose of this community..."
                  rows={3}
                  className="w-full px-3 py-2 rounded-md border border-[#E5E7EB] text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#374151] mb-2">
                  Color
                </label>
                <div className="flex gap-2">
                  {colorOptions.map((color) => (
                    <button
                      key={color}
                      onClick={() => setNewCommunity({ ...newCommunity, color })}
                      className={clsx(
                        "w-8 h-8 rounded-full transition-transform",
                        newCommunity.color === color && "ring-2 ring-offset-2 ring-[#1F2937] scale-110"
                      )}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-sm font-medium text-[#6B7280] hover:text-[#1F2937]"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateCommunity}
                disabled={!newCommunity.name.trim() || creating}
                className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Members Modal */}
      {showMembersModal && selectedCommunity && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-2xl p-6 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center"
                  style={{ backgroundColor: `${selectedCommunity.color}20` }}
                >
                  <Users className="w-5 h-5" style={{ color: selectedCommunity.color }} />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-[#1F2937]">{selectedCommunity.name}</h2>
                  <p className="text-sm text-[#6B7280]">
                    {selectedCommunity.memberCount} member{selectedCommunity.memberCount !== 1 ? "s" : ""}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowMembersModal(false);
                  setSelectedCommunity(null);
                  setCandidateSearchQuery("");
                }}
                className="p-1 rounded hover:bg-[#F3F4F6] text-[#6B7280]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {selectedCommunity.description && (
              <p className="text-sm text-[#6B7280] mb-4">{selectedCommunity.description}</p>
            )}

            {/* Add Members Section */}
            <div className="mb-4 border-b border-[#E5E7EB] pb-4">
              <label className="block text-sm font-medium text-[#374151] mb-2">
                <UserPlus className="w-4 h-4 inline mr-1" />
                Add Members
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
                <input
                  type="text"
                  value={candidateSearchQuery}
                  onChange={(e) => setCandidateSearchQuery(e.target.value)}
                  placeholder="Search candidates to add..."
                  className="w-full h-10 pl-10 pr-3 rounded-md border border-[#E5E7EB] text-sm placeholder:text-[#9CA3AF] focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                />
              </div>
              {candidateSearchQuery && (
                <div className="mt-2 max-h-40 overflow-y-auto border border-[#E5E7EB] rounded-md">
                  {(() => {
                    const memberIds = new Set(selectedCommunity.candidates.map((c) => c.id));
                    const availableCandidates = allCandidates.filter(
                      (c) =>
                        !memberIds.has(c.id) &&
                        (c.fullName.toLowerCase().includes(candidateSearchQuery.toLowerCase()) ||
                          c.email.toLowerCase().includes(candidateSearchQuery.toLowerCase()))
                    );
                    if (availableCandidates.length === 0) {
                      return (
                        <p className="p-3 text-sm text-[#6B7280] text-center">
                          No matching candidates found
                        </p>
                      );
                    }
                    return availableCandidates.slice(0, 5).map((candidate) => (
                      <button
                        key={candidate.id}
                        onClick={() => handleAddMember(candidate.id)}
                        disabled={addingMember}
                        className="w-full flex items-center gap-3 p-3 hover:bg-[#F9FAFB] transition-colors border-b last:border-b-0 border-[#E5E7EB] disabled:opacity-50"
                      >
                        <div className="w-8 h-8 rounded-full bg-[#E5E7EB] flex items-center justify-center text-xs font-medium text-[#6B7280]">
                          {candidate.fullName
                            .split(" ")
                            .map((n) => n[0])
                            .join("")
                            .toUpperCase()
                            .slice(0, 2)}
                        </div>
                        <div className="flex-1 min-w-0 text-left">
                          <p className="font-medium text-[#1F2937] text-sm truncate">{candidate.fullName}</p>
                          <p className="text-xs text-[#6B7280] truncate">{candidate.email}</p>
                        </div>
                        {addingMember ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[#6B7280]" />
                        ) : (
                          <Plus className="w-4 h-4 text-primary" />
                        )}
                      </button>
                    ));
                  })()}
                </div>
              )}
            </div>

            {/* Current Members */}
            <div className="flex-1 overflow-y-auto">
              <p className="text-sm font-medium text-[#374151] mb-2">Current Members</p>
              {selectedCommunity.candidates.length === 0 ? (
                <div className="text-center py-8">
                  <Users className="w-8 h-8 text-[#D1D5DB] mx-auto mb-2" />
                  <p className="text-sm text-[#6B7280]">No members in this community yet</p>
                  <p className="text-xs text-[#9CA3AF] mt-1">Search and add candidates above</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedCommunity.candidates.map((candidate) => (
                    <div
                      key={candidate.id}
                      className="flex items-center gap-3 p-3 rounded-lg hover:bg-[#F9FAFB] transition-colors group"
                    >
                      <div className="w-10 h-10 rounded-full bg-[#E5E7EB] flex items-center justify-center text-sm font-medium text-[#6B7280]">
                        {candidate.fullName
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .toUpperCase()
                          .slice(0, 2)}
                      </div>
                      <Link
                        href={`/dashboard/candidates/${candidate.id}`}
                        className="flex-1 min-w-0"
                      >
                        <p className="font-medium text-[#1F2937] truncate hover:text-primary">
                          {candidate.fullName}
                        </p>
                        <p className="text-sm text-[#6B7280] truncate">
                          {candidate.currentTitle || "No title"} {candidate.location && `• ${candidate.location}`}
                        </p>
                      </Link>
                      <button
                        onClick={() => handleRemoveMember(candidate.id)}
                        disabled={removingMember === candidate.id}
                        className="p-1.5 rounded hover:bg-[#FEE2E2] text-[#6B7280] hover:text-[#DC2626] opacity-0 group-hover:opacity-100 transition-all disabled:opacity-50"
                        title="Remove from community"
                      >
                        {removingMember === candidate.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <UserMinus className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Click outside to close menu */}
      {activeMenu && (
        <div className="fixed inset-0 z-0" onClick={() => setActiveMenu(null)} />
      )}
    </div>
  );
}
