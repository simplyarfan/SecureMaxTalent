"use client";

import React, { memo, useCallback } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { MapPin, Briefcase } from "lucide-react";

// ============================================
// Types
// ============================================

interface CandidateTag {
  id: string;
  name: string;
  color: string;
}

interface CandidateCommunity {
  id: string;
  name: string;
  color: string;
}

interface CandidateApplication {
  id: string;
  jobId: string;
  status: string;
  matchScore: number | null;
  job: {
    id: string;
    title: string;
    department: string | null;
  };
}

interface CandidateRowData {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  location: string | null;
  skills: string[];
  experienceYears: number | null;
  currentTitle: string | null;
  currentCompany: string | null;
  createdAt: string;
  applications: CandidateApplication[];
  tags: CandidateTag[];
  communities: CandidateCommunity[];
}

interface CandidateRowProps {
  candidate: CandidateRowData;
  isSelected: boolean;
  onToggleSelect: (id: string) => void;
  getAvatarColor: (id: string) => string;
  getInitials: (name: string) => string;
}

// ============================================
// Memoized Candidate Row
// ============================================

/**
 * Memoized candidate row component for performance optimization.
 * Only re-renders when props change.
 */
export const CandidateRow = memo(function CandidateRow({
  candidate,
  isSelected,
  onToggleSelect,
  getAvatarColor,
  getInitials,
}: CandidateRowProps) {
  const handleCheckboxChange = useCallback(() => {
    onToggleSelect(candidate.id);
  }, [candidate.id, onToggleSelect]);

  const statusColorMap: Record<string, string> = {
    NEW: "bg-[#DBEAFE] text-[#1E40AF]",
    SCREENING: "bg-[#FEF3C7] text-[#92400E]",
    INTERVIEW: "bg-[#E0E7FF] text-[#4F46E5]",
    OFFER: "bg-[#D1FAE5] text-[#065F46]",
    HIRED: "bg-[#A7F3D0] text-[#047857]",
    REJECTED: "bg-[#FEE2E2] text-[#991B1B]",
  };

  return (
    <tr className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB] transition-colors">
      <td className="px-4 py-4">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={handleCheckboxChange}
          className="w-4 h-4 rounded border-[#D1D5DB] text-primary focus:ring-primary"
        />
      </td>
      <td className="px-4 py-4">
        <Link
          href={`/dashboard/candidates/${candidate.id}`}
          className="flex items-center gap-3"
        >
          <div
            className={clsx(
              "w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-medium",
              getAvatarColor(candidate.id)
            )}
          >
            {getInitials(candidate.fullName)}
          </div>
          <div>
            <div className="font-medium text-[#1F2937]">
              {candidate.fullName}
            </div>
            <div className="text-sm text-[#6B7280]">{candidate.email}</div>
          </div>
        </Link>
      </td>
      <td className="px-4 py-4">
        <div className="text-sm text-[#374151]">
          {candidate.currentTitle || "-"}
        </div>
        <div className="text-xs text-[#6B7280]">
          {candidate.currentCompany || "-"}
        </div>
      </td>
      <td className="px-4 py-4">
        {candidate.location ? (
          <div className="flex items-center gap-1 text-sm text-[#6B7280]">
            <MapPin className="w-3 h-3" />
            {candidate.location}
          </div>
        ) : (
          <span className="text-sm text-[#9CA3AF]">-</span>
        )}
      </td>
      <td className="px-4 py-4">
        <div className="flex flex-wrap gap-1 max-w-[200px]">
          {candidate.skills.slice(0, 3).map((skill, i) => (
            <span
              key={i}
              className="px-2 py-0.5 bg-[#F3F4F6] text-[#374151] text-xs rounded"
            >
              {skill}
            </span>
          ))}
          {candidate.skills.length > 3 && (
            <span className="px-2 py-0.5 bg-[#F3F4F6] text-[#6B7280] text-xs rounded">
              +{candidate.skills.length - 3}
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-4">
        {candidate.applications.length > 0 ? (
          <div className="space-y-1">
            {candidate.applications.slice(0, 2).map((app) => (
              <div key={app.id} className="flex items-center gap-2">
                <span
                  className={clsx(
                    "px-2 py-0.5 text-xs rounded",
                    statusColorMap[app.status] || "bg-[#F3F4F6] text-[#6B7280]"
                  )}
                >
                  {app.status.replace("_", " ")}
                </span>
                <span className="text-xs text-[#6B7280] truncate max-w-[120px]">
                  {app.job.title}
                </span>
              </div>
            ))}
            {candidate.applications.length > 2 && (
              <span className="text-xs text-[#6B7280]">
                +{candidate.applications.length - 2} more
              </span>
            )}
          </div>
        ) : (
          <span className="text-sm text-[#9CA3AF]">No applications</span>
        )}
      </td>
    </tr>
  );
});

// ============================================
// Job Card Types
// ============================================

interface JobCardData {
  id: string;
  title: string;
  department: string | null;
  location: string | null;
  employmentType: string;
  status: string;
  createdAt: string;
  _count?: {
    applications: number;
  };
}

interface JobCardProps {
  job: JobCardData;
  onClick?: () => void;
}

// ============================================
// Memoized Job Card
// ============================================

/**
 * Memoized job card component for list views.
 */
export const JobCard = memo(function JobCard({ job, onClick }: JobCardProps) {
  const statusColors: Record<string, string> = {
    DRAFT: "bg-[#F3F4F6] text-[#6B7280]",
    OPEN: "bg-[#D1FAE5] text-[#065F46]",
    CLOSED: "bg-[#FEE2E2] text-[#991B1B]",
    PAUSED: "bg-[#FEF3C7] text-[#92400E]",
  };

  const employmentTypeLabels: Record<string, string> = {
    FULL_TIME: "Full-time",
    PART_TIME: "Part-time",
    CONTRACT: "Contract",
    INTERNSHIP: "Internship",
  };

  return (
    <div
      onClick={onClick}
      className="p-4 border border-[#E5E7EB] rounded-lg hover:border-primary hover:shadow-sm transition-all cursor-pointer"
    >
      <div className="flex items-start justify-between mb-2">
        <h3 className="font-medium text-[#1F2937]">{job.title}</h3>
        <span
          className={clsx(
            "px-2 py-0.5 text-xs rounded",
            statusColors[job.status] || statusColors.DRAFT
          )}
        >
          {job.status}
        </span>
      </div>
      <div className="flex items-center gap-4 text-sm text-[#6B7280] mb-3">
        {job.department && (
          <span className="flex items-center gap-1">
            <Briefcase className="w-3 h-3" />
            {job.department}
          </span>
        )}
        {job.location && (
          <span className="flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            {job.location}
          </span>
        )}
      </div>
      <div className="flex items-center justify-between">
        <span className="text-xs text-[#9CA3AF]">
          {employmentTypeLabels[job.employmentType] || job.employmentType}
        </span>
        {job._count && (
          <span className="text-xs text-[#6B7280]">
            {job._count.applications} applicant{job._count.applications !== 1 ? "s" : ""}
          </span>
        )}
      </div>
    </div>
  );
});

// ============================================
// Application Row Types
// ============================================

interface ApplicationRowData {
  id: string;
  status: string;
  appliedAt: string;
  matchScore: number | null;
  candidate: {
    id: string;
    fullName: string;
    email: string;
    currentTitle: string | null;
  };
}

interface ApplicationRowProps {
  application: ApplicationRowData;
  isSelected: boolean;
  onToggleSelect: (id: string) => void;
}

// ============================================
// Memoized Application Row
// ============================================

/**
 * Memoized application row for job applicants list.
 */
export const ApplicationRow = memo(function ApplicationRow({
  application,
  isSelected,
  onToggleSelect,
}: ApplicationRowProps) {
  const handleCheckboxChange = useCallback(() => {
    onToggleSelect(application.id);
  }, [application.id, onToggleSelect]);

  const statusColors: Record<string, string> = {
    NEW: "bg-[#DBEAFE] text-[#1E40AF]",
    SCREENING: "bg-[#FEF3C7] text-[#92400E]",
    INTERVIEW: "bg-[#E0E7FF] text-[#4F46E5]",
    OFFER: "bg-[#D1FAE5] text-[#065F46]",
    HIRED: "bg-[#A7F3D0] text-[#047857]",
    REJECTED: "bg-[#FEE2E2] text-[#991B1B]",
  };

  return (
    <tr className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB] transition-colors">
      <td className="px-4 py-4">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={handleCheckboxChange}
          className="w-4 h-4 rounded border-[#D1D5DB] text-primary focus:ring-primary"
        />
      </td>
      <td className="px-4 py-4">
        <Link
          href={`/dashboard/candidates/${application.candidate.id}`}
          className="font-medium text-[#1F2937] hover:text-primary"
        >
          {application.candidate.fullName}
        </Link>
        <div className="text-sm text-[#6B7280]">
          {application.candidate.email}
        </div>
      </td>
      <td className="px-4 py-4 text-sm text-[#374151]">
        {application.candidate.currentTitle || "-"}
      </td>
      <td className="px-4 py-4">
        <span
          className={clsx(
            "px-2 py-0.5 text-xs rounded",
            statusColors[application.status] || "bg-[#F3F4F6] text-[#6B7280]"
          )}
        >
          {application.status.replace("_", " ")}
        </span>
      </td>
      <td className="px-4 py-4">
        {application.matchScore !== null ? (
          <div className="flex items-center gap-2">
            <div className="w-16 h-2 bg-[#E5E7EB] rounded-full overflow-hidden">
              <div
                className={clsx(
                  "h-full rounded-full",
                  application.matchScore >= 80
                    ? "bg-[#10B981]"
                    : application.matchScore >= 60
                    ? "bg-[#F59E0B]"
                    : "bg-[#EF4444]"
                )}
                style={{ width: `${application.matchScore}%` }}
              />
            </div>
            <span className="text-sm text-[#6B7280]">
              {application.matchScore}%
            </span>
          </div>
        ) : (
          <span className="text-sm text-[#9CA3AF]">-</span>
        )}
      </td>
      <td className="px-4 py-4 text-sm text-[#6B7280]">
        {new Date(application.appliedAt).toLocaleDateString()}
      </td>
    </tr>
  );
});

// ============================================
// Utility Hooks
// ============================================

/**
 * Hook to create a stable callback for toggling selection
 */
export function useToggleSelect(
  setSelected: React.Dispatch<React.SetStateAction<string[]>>
) {
  return useCallback(
    (id: string) => {
      setSelected((prev) =>
        prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
      );
    },
    [setSelected]
  );
}
