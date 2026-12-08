"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import {
  CheckSquare,
  Plus,
  Flag,
  Calendar,
  Check,
  Clock,
  ChevronLeft,
  User,
  ArrowRight,
  Inbox,
  Send,
} from "lucide-react";
import { TaskCreateModal } from "@/components/modals/TaskCreateModal";
import { useTasks, type Task, type TasksResponse } from "@/hooks/useTasks";
import { TaskSkeleton } from "@/components/ui/Skeleton";

type TabType = "my" | "assigned_to_me" | "assigned_by_me";
type StatusFilter = "all" | "pending" | "completed";

interface TasksClientProps {
  initialData?: TasksResponse | null;
}

const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  const now = new Date();
  const diffDays = Math.floor((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return { text: `${Math.abs(diffDays)}d overdue`, isOverdue: true };
  } else if (diffDays === 0) {
    return { text: "Today", isOverdue: false };
  } else if (diffDays === 1) {
    return { text: "Tomorrow", isOverdue: false };
  } else if (diffDays < 7) {
    return { text: `${diffDays}d`, isOverdue: false };
  }
  return {
    text: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    isOverdue: false,
  };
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
        "flex items-start gap-3 p-4 border-b border-gray-200 hover:bg-gray-50 transition-colors",
        isCompleted && "opacity-60"
      )}
    >
      {/* Checkbox */}
      <button
        onClick={() => onStatusChange(task.id, isCompleted ? "PENDING" : "COMPLETED")}
        className={clsx(
          "w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-colors",
          isCompleted
            ? "bg-green-500 border-green-500 text-white"
            : "border-gray-300 hover:border-primary"
        )}
      >
        {isCompleted && <Check className="w-3 h-3" />}
      </button>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-2">
          <p
            className={clsx(
              "text-sm text-gray-800 flex-1",
              isCompleted && "line-through text-gray-500"
            )}
          >
            {task.title}
          </p>
          {task.flagged && !isCompleted && (
            <Flag className="w-4 h-4 text-red-500 fill-red-500 flex-shrink-0" />
          )}
        </div>

        {task.description && (
          <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">
            {task.description}
          </p>
        )}

        <div className="flex items-center gap-3 mt-2 flex-wrap">
          {dueDateInfo && !isCompleted && (
            <span
              className={clsx(
                "flex items-center gap-1 text-xs",
                dueDateInfo.isOverdue ? "text-red-500" : "text-gray-500"
              )}
            >
              <Calendar className="w-3 h-3" />
              {dueDateInfo.text}
            </span>
          )}

          {showAssignee && task.assignee && (
            <span className="flex items-center gap-1 text-xs text-gray-500">
              <ArrowRight className="w-3 h-3" />
              {task.assignee.fullName}
            </span>
          )}

          {showCreator && (
            <span className="flex items-center gap-1 text-xs text-gray-500">
              <User className="w-3 h-3" />
              {task.createdBy.fullName}
            </span>
          )}

          {isCompleted && task.completedAt && (
            <span className="flex items-center gap-1 text-xs text-green-600">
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
    <div className="min-h-[calc(100vh-56px)] bg-gray-50">
      <div className="max-w-4xl mx-auto px-6 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard"
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ChevronLeft className="w-5 h-5 text-gray-500" />
            </Link>
            <div>
              <h1 className="text-xl font-semibold text-gray-800">Tasks</h1>
              <p className="text-sm text-gray-500">
                Manage your tasks and assignments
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
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <div className="flex border-b border-gray-200">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={clsx(
                    "flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition-colors",
                    activeTab === tab.id
                      ? "text-primary border-b-2 border-primary bg-primary/5"
                      : "text-gray-500 hover:text-gray-800 hover:bg-gray-50"
                  )}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Status Filters */}
          <div className="flex items-center gap-2 p-3 border-b border-gray-200 bg-gray-50">
            {statusFilters.map((filter) => (
              <button
                key={filter.id}
                onClick={() => setStatusFilter(filter.id)}
                className={clsx(
                  "px-3 py-1.5 text-xs font-medium rounded-md transition-colors",
                  statusFilter === filter.id
                    ? "bg-white text-gray-800 shadow-sm border border-gray-200"
                    : "text-gray-500 hover:text-gray-800"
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
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckSquare className="w-8 h-8 text-gray-400" />
                </div>
                <h3 className="text-lg font-medium text-gray-800 mb-1">
                  No tasks found
                </h3>
                <p className="text-sm text-gray-500">
                  {activeTab === "my" && "Create a new task to get started"}
                  {activeTab === "assigned_to_me" && "No tasks have been assigned to you"}
                  {activeTab === "assigned_by_me" && "You haven't assigned any tasks yet"}
                </p>
              </div>
            ) : statusFilter === "all" ? (
              <>
                {/* Pending Section */}
                {pendingTasks.length > 0 && (
                  <div>
                    <div className="px-4 py-2 bg-gray-50 border-b border-gray-200">
                      <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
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
                    <div className="px-4 py-2 bg-gray-50 border-b border-gray-200">
                      <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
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
