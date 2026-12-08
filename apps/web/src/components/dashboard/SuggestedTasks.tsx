"use client";

import { useState, memo } from "react";
import { clsx } from "clsx";
import Link from "next/link";
import { TaskCreateModal } from "@/components/modals/TaskCreateModal";
import {
  Lightbulb,
  Users,
  MessageSquare,
  Calendar,
  FileCheck,
  ChevronRight,
  ChevronDown,
  Megaphone,
  UserPlus,
  Clock,
  CheckCircle2,
  ListPlus,
  ArrowRight,
} from "lucide-react";

interface SuggestedTaskCandidate {
  id: string;
  applicationId: string;
  jobId?: string;
  name: string;
  jobTitle: string;
}

export interface SuggestedTask {
  id: string;
  type: string;
  title: string;
  description: string;
  href: string;
  priority: "high" | "medium" | "low";
  candidates?: SuggestedTaskCandidate[];
}

interface SuggestedTasksProps {
  tasks: SuggestedTask[];
  className?: string;
}

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  review_candidates: Users,
  follow_up: MessageSquare,
  schedule_interviews: Calendar,
  process_applications: FileCheck,
  promote_job: Megaphone,
  source_candidates: UserPlus,
  respond_candidates: MessageSquare,
  pipeline_action: Clock,
};

const priorityColors = {
  high: {
    bg: "bg-red-50",
    border: "border-red-100",
    icon: "text-red-500",
    badge: "bg-red-100 text-red-600",
    expandedBg: "bg-red-50/50",
  },
  medium: {
    bg: "bg-amber-50",
    border: "border-amber-100",
    icon: "text-amber-500",
    badge: "bg-amber-100 text-amber-600",
    expandedBg: "bg-amber-50/50",
  },
  low: {
    bg: "bg-blue-50",
    border: "border-blue-100",
    icon: "text-blue-500",
    badge: "bg-blue-100 text-blue-600",
    expandedBg: "bg-blue-50/50",
  },
};

const ExpandableTask = memo(function ExpandableTask({
  task,
  onMakeTask,
}: {
  task: SuggestedTask;
  onMakeTask: (task: SuggestedTask) => void;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const Icon = iconMap[task.type] || Lightbulb;
  const colors = priorityColors[task.priority];
  const hasCandidates = task.candidates && task.candidates.length > 0;
  const isJobType = task.type === "source_candidates";

  const handleToggle = (e: React.MouseEvent) => {
    if (hasCandidates) {
      e.preventDefault();
      setIsExpanded(!isExpanded);
    }
  };

  // Determine link destination for each candidate
  const getCandidateHref = (candidate: SuggestedTaskCandidate) => {
    if (isJobType) {
      // For jobs, link to the job page
      return `/dashboard/jobs/${candidate.applicationId}`;
    }
    // For candidates, link directly to the applicant page within the job context
    if (candidate.jobId) {
      return `/dashboard/jobs/${candidate.jobId}/applicants/${candidate.applicationId}`;
    }
    // Fallback to candidate profile if jobId is not available
    return `/dashboard/candidates/${candidate.id}?application=${candidate.applicationId}`;
  };

  return (
    <div className={clsx("rounded-lg border overflow-hidden transition-all", colors.border)}>
      {/* Main task header - clickable to expand */}
      <button
        onClick={handleToggle}
        className={clsx(
          "w-full flex items-center justify-between p-3 transition-all text-left",
          "hover:shadow-sm",
          colors.bg,
          hasCandidates && "cursor-pointer"
        )}
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className={clsx("w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0", colors.bg)}>
            <Icon className={clsx("w-4 h-4", colors.icon)} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-800 truncate">
              {task.title}
            </p>
            <p className="text-xs text-gray-500 truncate">
              {task.description}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 ml-2 flex-shrink-0">
          {task.priority === "high" && (
            <span className={clsx("px-1.5 py-0.5 rounded text-[10px] font-medium", colors.badge)}>
              Priority
            </span>
          )}
          {hasCandidates ? (
            <ChevronDown
              className={clsx(
                "w-4 h-4 text-gray-400 transition-transform duration-200",
                isExpanded && "rotate-180"
              )}
            />
          ) : (
            <Link href={task.href} className="p-1 hover:bg-white/50 rounded">
              <ChevronRight className="w-4 h-4 text-gray-400" />
            </Link>
          )}
        </div>
      </button>

      {/* Expandable candidate list */}
      <div
        className={clsx(
          "overflow-hidden transition-all duration-200 ease-in-out",
          isExpanded ? "max-h-[400px] opacity-100" : "max-h-0 opacity-0"
        )}
      >
        <div className={clsx("border-t", colors.border, colors.expandedBg)}>
          <div className="p-2 space-y-1">
            {task.candidates?.slice(0, 8).map((candidate) => (
              <Link
                key={candidate.applicationId}
                href={getCandidateHref(candidate)}
                className="flex items-center justify-between p-2 rounded-md bg-white hover:bg-gray-50 border border-gray-100 transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-semibold flex-shrink-0">
                    {candidate.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .toUpperCase()
                      .slice(0, 2)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate group-hover:text-primary transition-colors">
                      {candidate.name}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      {candidate.jobTitle}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-primary transition-colors flex-shrink-0" />
              </Link>
            ))}

            {/* View all link if there are more candidates */}
            {task.candidates && task.candidates.length > 8 && (
              <Link
                href={task.href}
                className="flex items-center justify-center gap-1 p-2 text-xs font-medium text-primary hover:text-primary-hover transition-colors"
              >
                View all {task.candidates.length} {isJobType ? "jobs" : "candidates"}
                <ArrowRight className="w-3 h-3" />
              </Link>
            )}
          </div>

          {/* Footer with view all action */}
          <div className={clsx("flex items-center justify-between gap-3 px-3 py-2 border-t", colors.border)}>
            <button
              type="button"
              onClick={() => onMakeTask(task)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink hover:underline"
            >
              <ListPlus className="w-3.5 h-3.5" />
              Assign as a task
            </button>
            <Link
              href={task.href}
              className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-ink transition-colors"
            >
              View all in {isJobType ? "Jobs" : "Candidates"}
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
});

export function SuggestedTasks({ tasks, className }: SuggestedTasksProps) {
  const [taskDraft, setTaskDraft] = useState<{ title: string; description: string } | null>(null);

  if (!tasks || tasks.length === 0) {
    return (
      <div className={clsx("flex flex-col items-center justify-center py-8 text-center", className)}>
        <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center mb-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-500" />
        </div>
        <p className="text-sm font-medium text-gray-800">All caught up!</p>
        <p className="text-xs text-gray-500 mt-1">No pending tasks or suggestions right now</p>
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="flex items-center gap-2 mb-3">
        <Lightbulb className="w-4 h-4 text-amber-500" />
        <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
          Suggested Actions
        </span>
        <span className="text-xs text-gray-400">
          (click to expand)
        </span>
      </div>

      <div className="space-y-2">
        {tasks.slice(0, 5).map((task) => (
          <ExpandableTask
            key={task.id}
            task={task}
            onMakeTask={(t) =>
              setTaskDraft({
                title: t.title,
                description: [
                  t.description,
                  ...(t.candidates || []).slice(0, 10).map((c) => `• ${c.name}${c.jobTitle ? ` (${c.jobTitle})` : ""}`),
                ].join("\n"),
              })
            }
          />
        ))}
      </div>

      <TaskCreateModal isOpen={!!taskDraft} onClose={() => setTaskDraft(null)} defaults={taskDraft ?? undefined} />
    </div>
  );
}
