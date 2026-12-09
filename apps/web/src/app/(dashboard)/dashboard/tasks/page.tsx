"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import {
  CheckSquare,
  Plus,
  Flag,
  Calendar,
  Check,
  Clock,
  User,
  ArrowRight,
  Inbox,
  Send,
} from "lucide-react";
import { TaskCreateModal } from "@/components/modals/TaskCreateModal";
import { useTasks, type Task, type TasksResponse } from "@/hooks/useTasks";
import { TaskSkeleton } from "@/components/ui/Skeleton";
import { describeDueDate } from "@/lib/shared-utils";

type TabType = "my" | "assigned_to_me" | "assigned_by_me";
type StatusFilter = "all" | "pending" | "completed";

interface TasksClientProps {
  initialData?: TasksResponse | null;
}

const formatDate = (dateString: string) => {
  const info = describeDueDate(dateString);
  return { text: info?.label ?? "", isOverdue: info?.isOverdue ?? false };
};

function TaskCard({
  task,
  showAssignee,
  showCreator,
  onStatusChange,
}: {
  task: Task;
  showAssignee?: boolean;
  showCreator?: boolean;
  onStatusChange: (id: string, status: string) => void;
}) {
  const isCompleted = task.status === "COMPLETED";
  const dueDateInfo = task.dueDate ? formatDate(task.dueDate) : null;

  return (
    <div
      className={clsx(
        "flex items-start gap-3 p-4 border-b border-line hover:bg-surface transition-colors",
        isCompleted && "opacity-60"
      )}
    >
      {/* Checkbox */}
      <button
        onClick={() => onStatusChange(task.id, isCompleted ? "PENDING" : "COMPLETED")}
        className={clsx(
          "w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-colors",
          isCompleted
            ? "bg-emerald-500 border-emerald-500 text-white"
            : "border-line hover:border-primary"
        )}
      >
        {isCompleted && <Check className="w-3 h-3" />}
      </button>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-2">
          <p
            className={clsx(
              "text-sm text-ink flex-1",
              isCompleted && "line-through text-ink-muted"
            )}
          >
            {task.title}
          </p>
          {task.flagged && !isCompleted && (
            <Flag className="w-4 h-4 text-red-500 fill-red-500 flex-shrink-0" />
          )}
        </div>

        {task.description && (
          <p className="text-xs text-ink-muted mt-0.5 line-clamp-1">
            {task.description}
          </p>
        )}

        <div className="flex items-center gap-3 mt-2 flex-wrap">
          {dueDateInfo && !isCompleted && (
            <span
              className={clsx(
                "flex items-center gap-1 text-xs",
                dueDateInfo.isOverdue ? "text-red-500" : "text-ink-muted"
              )}
            >
              <Calendar className="w-3 h-3" />
              {dueDateInfo.text}
            </span>
          )}

          {showAssignee && task.assignee && (
            <span className="flex items-center gap-1 text-xs text-ink-muted">
              <ArrowRight className="w-3 h-3" />
              {task.assignee.fullName}
            </span>
          )}

          {showCreator && (
            <span className="flex items-center gap-1 text-xs text-ink-muted">
              <User className="w-3 h-3" />
              {task.createdBy.fullName}
            </span>
          )}

          {isCompleted && task.completedAt && (
            <span className="flex items-center gap-1 text-xs text-emerald-600">
              <Check className="w-3 h-3" />
              Completed {new Date(task.completedAt).toLocaleDateString()}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function TasksContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState<TabType>(
    initialTab === "assigned_to_me" || initialTab === "assigned_by_me" ? initialTab : "my"
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Use the tasks hook with real-time polling (10 second intervals)
  const {
    tasks,
    isLoading,
    toggleTaskStatus,
    refresh: mutate,
  } = useTasks(
    {
      type: activeTab,
      status: statusFilter !== "all" ? (statusFilter === "pending" ? "PENDING" : "COMPLETED") : undefined,
    },
    true
  );

  const handleStatusChange = async (taskId: string, newStatus: string) => {
    await toggleTaskStatus(taskId, newStatus === "COMPLETED" ? "PENDING" : "COMPLETED");
  };

  const tabs = [
    { id: "my" as TabType, label: "My Tasks", icon: CheckSquare },
    { id: "assigned_to_me" as TabType, label: "Assigned to Me", icon: Inbox },
    { id: "assigned_by_me" as TabType, label: "Assigned by Me", icon: Send },
  ];

  const statusFilters = [
    { id: "pending" as StatusFilter, label: "Pending" },
    { id: "completed" as StatusFilter, label: "Completed" },
    { id: "all" as StatusFilter, label: "All" },
  ];

  // Separate tasks by status for display
  const pendingTasks = tasks.filter((t) => t.status === "PENDING" || t.status === "IN_PROGRESS");
  const completedTasks = tasks.filter((t) => t.status === "COMPLETED");

  return (
    <div className="min-h-[calc(100vh-64px)]">
      <div className="mx-auto max-w-4xl px-4 py-7 sm:px-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <div>
              <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-ink">Tasks</h1>
              <p className="text-sm text-ink-muted">
                Your to-dos, and anything you have handed to someone
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Task
          </button>
        </div>

        {/* Tabs */}
        <div className="bg-white border border-line rounded-xl overflow-hidden">
          <div className="flex border-b border-line">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={clsx(
                    "flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition-colors",
                    activeTab === tab.id
                      ? "text-ink border-b-2 border-ink"
                      : "text-ink-muted hover:text-ink hover:bg-surface"
                  )}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Status Filters */}
          <div className="flex items-center gap-2 p-3 border-b border-line bg-surface">
            {statusFilters.map((filter) => (
              <button
                key={filter.id}
                onClick={() => setStatusFilter(filter.id)}
                className={clsx(
                  "px-3 py-1.5 text-xs font-medium rounded-md transition-colors",
                  statusFilter === filter.id
                    ? "bg-white text-ink shadow-sm border border-line"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>

          {/* Task List */}
          <div>
            {isLoading ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <TaskSkeleton key={i} />
                ))}
              </div>
            ) : tasks.length === 0 ? (
              <div className="p-12 text-center">
                <div className="w-16 h-16 bg-surface rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckSquare className="w-8 h-8 text-ink-soft" />
                </div>
                <h3 className="text-lg font-medium text-ink mb-1">
                  Nothing to do
                </h3>
                <p className="text-sm text-ink-muted">
                  {activeTab === "my" && "Add a task, or link one to a candidate from their profile."}
                  {activeTab === "assigned_to_me" && "No tasks have been assigned to you"}
                  {activeTab === "assigned_by_me" && "You haven't assigned any tasks yet"}
                </p>
              </div>
            ) : statusFilter === "all" ? (
              <>
                {/* Pending Section */}
                {pendingTasks.length > 0 && (
                  <div>
                    <div className="px-4 py-2 bg-surface border-b border-line">
                      <span className="text-xs font-medium text-ink-muted uppercase tracking-wide">
                        Pending ({pendingTasks.length})
                      </span>
                    </div>
                    {pendingTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        showAssignee={activeTab === "assigned_by_me"}
                        showCreator={activeTab === "assigned_to_me"}
                        onStatusChange={handleStatusChange}
                      />
                    ))}
                  </div>
                )}

                {/* Completed Section */}
                {completedTasks.length > 0 && (
                  <div>
                    <div className="px-4 py-2 bg-surface border-b border-line">
                      <span className="text-xs font-medium text-ink-muted uppercase tracking-wide">
                        Completed ({completedTasks.length})
                      </span>
                    </div>
                    {completedTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        showAssignee={activeTab === "assigned_by_me"}
                        showCreator={activeTab === "assigned_to_me"}
                        onStatusChange={handleStatusChange}
                      />
                    ))}
                  </div>
                )}
              </>
            ) : (
              // Single section for filtered view
              tasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  showAssignee={activeTab === "assigned_by_me"}
                  showCreator={activeTab === "assigned_to_me"}
                  onStatusChange={handleStatusChange}
                />
              ))
            )}
          </div>
        </div>
      </div>

      <TaskCreateModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={() => mutate()}
      />
    </div>
  );
}

export default function TasksClient() {
  return (
    <Suspense fallback={<TaskSkeleton />}>
      <TasksContent />
    </Suspense>
  );
}
