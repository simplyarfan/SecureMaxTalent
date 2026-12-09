"use client";

import { Skeleton } from "@/components/ui/Skeleton";
import { Calendar, Video, MapPin, Phone, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { clsx } from "clsx";
import { useState, useRef, useEffect, memo } from "react";

interface Interview {
  id: string;
  applicationId?: string;
  candidateId?: string;
  candidateName: string;
  jobTitle: string;
  scheduledAt: string;
  duration: number;
  type?: "VIDEO" | "IN_PERSON" | "PHONE";
  meetingUrl?: string | null;
  location?: string | null;
}

interface UpcomingInterviewsProps {
  interviews: Interview[];
  isLoading?: boolean;
}

function formatTime(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === tomorrow.toDateString()) return "Tomorrow";

  return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function isToday(dateString: string): boolean {
  const date = new Date(dateString);
  const today = new Date();
  return date.toDateString() === today.toDateString();
}

function isWithinHour(dateString: string): boolean {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = date.getTime() - now.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);
  return diffHours >= 0 && diffHours <= 1;
}

const InterviewCard = memo(function InterviewCard({ interview }: { interview: Interview }) {
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const interviewIsToday = isToday(interview.scheduledAt);
  const canJoinNow = isWithinHour(interview.scheduledAt) && interview.type === "VIDEO" && interview.meetingUrl;

  // Close menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const TypeIcon = interview.type === "VIDEO" ? Video : interview.type === "PHONE" ? Phone : MapPin;

  return (
    <div className="flex items-start gap-3 p-3 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors">
      {/* Avatar */}
      <Link
        href={interview.candidateId ? `/dashboard/candidates/${interview.candidateId}` : "#"}
        className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center text-xs font-semibold flex-shrink-0 hover:opacity-80 transition-opacity"
      >
        {getInitials(interview.candidateName)}
      </Link>

      {/* Info */}
      <div className="flex-1 min-w-0">
        {interview.candidateId ? (
          <Link
            href={`/dashboard/candidates/${interview.candidateId}`}
            className="text-sm font-medium text-gray-800 truncate block hover:text-primary transition-colors"
          >
            {interview.candidateName}
          </Link>
        ) : (
          <p className="text-sm font-medium text-gray-800 truncate">{interview.candidateName}</p>
        )}
        <p className="text-xs text-gray-500 truncate">for {interview.jobTitle}</p>
        {/* Each piece stays on one line; the row wraps between pieces in narrow columns */}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 whitespace-nowrap">
          <TypeIcon className="w-3 h-3 text-gray-400" aria-hidden="true" />
          <span className={clsx(
            "text-xs",
            interviewIsToday ? "text-primary font-medium" : "text-gray-500"
          )}>
            {formatDate(interview.scheduledAt)}
          </span>
          <span className="text-xs text-gray-500">{formatTime(interview.scheduledAt)}</span>
          <span className="text-xs text-gray-400">{interview.duration} min</span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 flex-shrink-0">
        {canJoinNow && interview.meetingUrl && (
          <a
            href={interview.meetingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 bg-primary text-white text-xs font-medium rounded-lg hover:bg-primary-hover transition-colors"
          >
            Join
          </a>
        )}

        {/* Actions Menu */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="p-1.5 rounded-lg hover:bg-gray-200 transition-colors"
            aria-label="Interview actions"
            aria-haspopup="menu"
            aria-expanded={showMenu}
          >
            <MoreHorizontal className="w-4 h-4 text-gray-500" />
          </button>

          {showMenu && (
            <div className="absolute right-0 top-full mt-1 w-40 bg-white border border-gray-200 rounded-lg shadow-lg py-1 z-10">
              <Link
                href={interview.candidateId ? `/dashboard/candidates/${interview.candidateId}` : "#"}
                className="block px-3 py-2 text-sm text-gray-800 hover:bg-gray-100"
              >
                View Candidate
              </Link>
              {interview.type === "VIDEO" && interview.meetingUrl && (
                <a
                  href={interview.meetingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block px-3 py-2 text-sm text-gray-800 hover:bg-gray-100"
                >
                  Join Meeting
                </a>
              )}
              <Link
                href={interview.applicationId ? `/dashboard/candidates/${interview.candidateId}?tab=interviews` : "#"}
                className="block px-3 py-2 text-sm text-gray-800 hover:bg-gray-100"
              >
                Reschedule
              </Link>
              <Link
                href={interview.applicationId ? `/dashboard/candidates/${interview.candidateId}?tab=interviews` : "#"}
                className="block px-3 py-2 text-sm text-red-600 hover:bg-gray-100"
              >
                Cancel Interview
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export function UpcomingInterviews({ interviews, isLoading = false }: UpcomingInterviewsProps) {
  if (isLoading) {
    return <UpcomingInterviewsSkeleton />;
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 w-full h-full flex flex-col min-h-0">
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <h3 className="text-sm font-semibold text-gray-800">Upcoming Interviews</h3>
        {interviews.length > 0 && (
          <span className="text-xs text-gray-500">{interviews.length} scheduled</span>
        )}
      </div>

      {interviews.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-6 text-center flex-1">
          <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center mb-3">
            <Calendar className="w-5 h-5 text-gray-400" />
          </div>
          <p className="text-sm text-gray-500">No upcoming interviews</p>
        </div>
      ) : (
        <div className="space-y-3 flex-1 overflow-y-auto min-h-0 pr-1">
          {interviews.map((interview) => (
            <InterviewCard key={interview.id} interview={interview} />
          ))}
        </div>
      )}
    </div>
  );
}

export function UpcomingInterviewsSkeleton() {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="space-y-3">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-gray-50">
            <Skeleton className="w-9 h-9 rounded-full flex-shrink-0" />
            <div className="flex-1">
              <Skeleton className="h-4 w-28 mb-1" />
              <Skeleton className="h-3 w-36 mb-2" />
              <Skeleton className="h-3 w-32" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
