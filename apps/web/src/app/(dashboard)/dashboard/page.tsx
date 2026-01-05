"use client";

import { useState } from "react";
import { clsx } from "clsx";
import useSWR from "swr";
import {
  Upload,
  DollarSign,
  ClipboardList,
  MessageSquare,
  Flag,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ListFilter,
  ArrowUpDown,
  ChevronDown,
  Plus,
  Check,
} from "lucide-react";
import { TaskCreateModal } from "@/components/modals/TaskCreateModal";
import { TaskSkeleton, ActivitySkeleton, InterviewSkeleton } from "@/components/ui/Skeleton";

// Task type icons mapping
const taskIcons: Record<string, typeof Upload> = {
  publish: Upload,
  offer: DollarSign,
  scorecard: ClipboardList,
  feedback: MessageSquare,
};

// Priority colors
const priorityColors: Record<string, string> = {
  LOW: "bg-[#E5E7EB] text-[#6B7280]",
  MEDIUM: "bg-[#DBEAFE] text-[#2563EB]",
  HIGH: "bg-[#FEF3C7] text-[#D97706]",
  URGENT: "bg-[#FEE2E2] text-[#DC2626]",
};

interface Task {
  id: string;
  title: string;
  description: string | null;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  dueDate: string | null;
  createdAt: string;
  assignee?: { id: string; fullName: string; avatarUrl: string | null } | null;
  createdBy?: { id: string; fullName: string; avatarUrl: string | null } | null;
}

interface Activity {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  user?: { id: string; fullName: string } | null;
  metadata?: Record<string, unknown>;
}

interface DashboardResponse {
  success: boolean;
  data: {
    metrics: {
      activeJobs: number;
      totalCandidates: number;
      newThisWeek: number;
    };
    approvals: {
      offers: number;
      jobs: number;
    };
  };
}

interface TasksResponse {
  success: boolean;
  data: Task[];
}

interface ActivitiesResponse {
  success: boolean;
  data: Activity[];
}

interface Interview {
  id: string;
  title: string;
  scheduledAt: string;
  duration: number;
  location: string | null;
  status: string;
  application: {
    id: string;
    candidate: {
      id: string;
      fullName: string;
    };
    job: {
      id: string;
      title: string;
    };
  };
}

interface InterviewsResponse {
  success: boolean;
  data: Interview[];
}

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<"tasks" | "activity">("tasks");
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);

  // SWR for instant data fetching with caching
  const { data: tasksData, mutate: mutateTasks } = useSWR<TasksResponse>(
    "/api/tasks",
    {
      refreshInterval: 10000, // Refresh every 10 seconds
      revalidateOnFocus: true,
      dedupingInterval: 2000,
    }
  );

  const { data: activitiesData } = useSWR<ActivitiesResponse>(
    "/api/activities?limit=10",
    {
      refreshInterval: 30000, // Refresh every 30 seconds
      revalidateOnFocus: true,
    }
  );

  // Fetch upcoming interviews
  const { data: interviewsData } = useSWR<InterviewsResponse>(
    "/api/interviews?upcoming=true&limit=5",
    {
      refreshInterval: 30000, // Refresh every 30 seconds
      revalidateOnFocus: true,
    }
  );

  // Fetch dashboard stats (At-a-Glance metrics)
  const { data: dashboardData } = useSWR<DashboardResponse>(
    "/api/dashboard",
    {
      refreshInterval: 30000, // Refresh every 30 seconds
      revalidateOnFocus: true,
    }
  );

  const dashboardMetrics = dashboardData?.success ? dashboardData.data.metrics : null;
  const dashboardApprovals = dashboardData?.success ? dashboardData.data.approvals : null;

  // Check if initial load (no data yet) - show skeletons
  const isInitialLoad = !tasksData && !activitiesData;

  const tasks = tasksData?.success ? tasksData.data : [];
  const activities = activitiesData?.success ? activitiesData.data : [];
  const upcomingInterviews = interviewsData?.success ? interviewsData.data : [];

  const toggleTaskStatus = async (taskId: string, currentStatus: string) => {
    const newStatus = currentStatus === "COMPLETED" ? "PENDING" : "COMPLETED";

    // Optimistic update for instant UI feedback
    mutateTasks(
      (prev) =>
        prev
          ? {
              ...prev,
              data: prev.data.map((t) =>
                t.id === taskId ? { ...t, status: newStatus as Task["status"] } : t
              ),
            }
          : prev,
      false
    );

    try {
      await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      mutateTasks(); // Revalidate
    } catch (error) {
      console.error("Error updating task:", error);
      mutateTasks(); // Revert on error
    }
  };

  const formatDueDate = (dateString: string | null) => {
    if (!dateString) return null;
    const date = new Date(dateString);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    if (date.toDateString() === today.toDateString()) return "Today";
    if (date.toDateString() === tomorrow.toDateString()) return "Tomorrow";

    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const formatActivityTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins} min ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`;
    return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`;
  };

  const formatActivityAction = (activity: Activity) => {
    const action = activity.action.replace(/_/g, " ");
    const metadata = activity.metadata as Record<string, string> | undefined;

    if (metadata?.candidateName) {
      return { action, highlight: metadata.candidateName, suffix: metadata.jobTitle ? `for ${metadata.jobTitle}` : "" };
    }
    if (metadata?.jobTitle) {
      return { action, highlight: metadata.jobTitle, suffix: "" };
    }
    return { action, highlight: "", suffix: "" };
  };

  return (
    <div className="flex min-h-[calc(100vh-56px)]">
      {/* Main Content */}
      <div className="flex-1 p-6 overflow-auto">
        <div className="max-w-4xl">
        {/* Tabs */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] mb-6">
          <div className="flex items-center">
            <button
              onClick={() => setActiveTab("tasks")}
              className={clsx(
                "px-4 py-3 text-sm font-medium border-b-2 transition-colors",
                activeTab === "tasks"
                  ? "border-primary text-[#1F2937]"
                  : "border-transparent text-[#6B7280] hover:text-[#1F2937]"
              )}
            >
              Tasks ({tasks.length})
            </button>
            <button
              onClick={() => setActiveTab("activity")}
              className={clsx(
                "px-4 py-3 text-sm font-medium border-b-2 transition-colors",
                activeTab === "activity"
                  ? "border-primary text-[#1F2937]"
                  : "border-transparent text-[#6B7280] hover:text-[#1F2937]"
              )}
            >
              Activity ({activities.length})
            </button>
          </div>
          {activeTab === "tasks" && (
            <button
              onClick={() => setIsTaskModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Task
            </button>
          )}
        </div>

        {activeTab === "tasks" && (
          <>
            {/* Task Filters */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="text-sm text-[#1F2937]">My Tasks</span>
                <button className="p-1 hover:bg-[#F3F4F6] rounded">
                  <ChevronDown className="w-4 h-4 text-[#6B7280]" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-[#6B7280] border border-[#E5E7EB] rounded-md hover:bg-[#F3F4F6]">
                  <ListFilter className="w-4 h-4" />
                  Task type
                </button>
                <button className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-[#6B7280] border border-[#E5E7EB] rounded-md hover:bg-[#F3F4F6]">
                  <Flag className="w-4 h-4" />
                  Priority
                </button>
                <button className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-[#6B7280] border border-[#E5E7EB] rounded-md hover:bg-[#F3F4F6]">
                  Status
                </button>
                <button className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-[#6B7280] border border-[#E5E7EB] rounded-md hover:bg-[#F3F4F6]">
                  <ArrowUpDown className="w-4 h-4" />
                  Sort
                </button>
              </div>
            </div>

            {/* Task List */}
            <div className="space-y-1">
              {!tasksData ? (
                // Skeleton loading state
                <>
                  <TaskSkeleton />
                  <TaskSkeleton />
                  <TaskSkeleton />
                </>
              ) : tasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <ClipboardList className="w-12 h-12 text-[#9CA3AF] mb-3" />
                  <h3 className="text-lg font-medium text-[#1F2937] mb-1">No tasks yet</h3>
                  <p className="text-sm text-[#6B7280] mb-4">Create your first task to get started</p>
                  <button
                    onClick={() => setIsTaskModalOpen(true)}
                    className="flex items-center gap-1.5 px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Task
                  </button>
                </div>
              ) : (
                tasks.map((task) => {
                  const dueDate = formatDueDate(task.dueDate);
                  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== "COMPLETED";
                  const isCompleted = task.status === "COMPLETED";

                  return (
                    <div
                      key={task.id}
                      className={clsx(
                        "flex items-center gap-4 p-4 bg-white border border-[#E5E7EB] rounded-lg hover:shadow-sm transition-shadow",
                        isCompleted && "opacity-60"
                      )}
                    >
                      {/* Checkbox */}
                      <button
                        onClick={() => toggleTaskStatus(task.id, task.status)}
                        className={clsx(
                          "w-5 h-5 rounded border-2 flex items-center justify-center transition-colors flex-shrink-0",
                          isCompleted
                            ? "bg-primary border-primary text-white"
                            : "border-[#D1D5DB] hover:border-primary"
                        )}
                      >
                        {isCompleted && <Check className="w-3 h-3" />}
                      </button>

                      {/* Task Icon */}
                      <div
                        className={clsx(
                          "w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0",
                          priorityColors[task.priority] || "bg-[#DBEAFE] text-[#2563EB]"
                        )}
                      >
                        <ClipboardList className="w-5 h-5" />
                      </div>

                      {/* Task Content */}
                      <div className="flex-1 min-w-0">
                        <p className={clsx("text-sm", isCompleted ? "text-[#9CA3AF] line-through" : "text-[#1F2937]")}>
                          {task.title}
                        </p>
                        {task.description && (
                          <p className="text-xs text-[#6B7280] mt-0.5 truncate">{task.description}</p>
                        )}
                      </div>

                      {/* Task Meta */}
                      <div className="flex items-center gap-3 flex-shrink-0">
                        {/* Priority Flag */}
                        {(task.priority === "HIGH" || task.priority === "URGENT") && (
                          <Flag
                            className={clsx(
                              "w-4 h-4",
                              task.priority === "URGENT" ? "text-[#EF4444]" : "text-[#F59E0B]"
                            )}
                            fill={task.priority === "URGENT" ? "#EF4444" : "#F59E0B"}
                          />
                        )}

                        {/* Due Date */}
                        {dueDate && (
                          <span
                            className={clsx(
                              "text-sm",
                              isOverdue ? "text-[#EF4444] font-medium" : "text-[#6B7280]"
                            )}
                          >
                            {dueDate}
                          </span>
                        )}

                        {/* Assignee Avatar */}
                        {task.assignee && (
                          <div
                            className="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center text-[10px] font-semibold"
                            title={task.assignee.fullName}
                          >
                            {task.assignee.fullName
                              .split(" ")
                              .map((n) => n[0])
                              .join("")
                              .toUpperCase()}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-center gap-2 mt-6 text-sm text-[#6B7280]">
              <button className="p-1 hover:bg-[#F3F4F6] rounded disabled:opacity-50" disabled>
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button className="p-1 hover:bg-[#F3F4F6] rounded disabled:opacity-50" disabled>
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span>PREVIOUS</span>
              <span className="mx-4">|</span>
              <span>NEXT</span>
              <button className="p-1 hover:bg-[#F3F4F6] rounded">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}

        {activeTab === "activity" && (
          <div className="space-y-4">
            {!activitiesData ? (
              // Skeleton loading state
              <>
                <ActivitySkeleton />
                <ActivitySkeleton />
                <ActivitySkeleton />
                <ActivitySkeleton />
              </>
            ) : activities.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <MessageSquare className="w-12 h-12 text-[#9CA3AF] mb-3" />
                <h3 className="text-lg font-medium text-[#1F2937] mb-1">No activity yet</h3>
                <p className="text-sm text-[#6B7280]">Activity will appear here as you and your team take actions</p>
              </div>
            ) : (
              activities.map((activity) => {
                const { action, highlight, suffix } = formatActivityAction(activity);
                const userName = activity.user?.fullName || "System";
                return (
                  <div
                    key={activity.id}
                    className="flex items-start gap-3 p-4 bg-white border border-[#E5E7EB] rounded-lg"
                  >
                    <div className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center text-xs font-semibold">
                      {userName
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm text-[#1F2937]">
                        <span className="font-medium">{userName}</span>{" "}
                        {action}
                        {highlight && (
                          <>
                            {" "}
                            <span className="font-medium">{highlight}</span>
                          </>
                        )}
                        {suffix && <span> {suffix}</span>}
                      </p>
                      <p className="text-xs text-[#6B7280] mt-1">
                        {formatActivityTime(activity.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
        </div>
      </div>

      {/* Right Sidebar - At-a-Glance */}
      <div className="w-80 flex-shrink-0 p-6 border-l border-[#E5E7EB] bg-white">
        <h2 className="text-base font-semibold text-[#1F2937] mb-4">At-a-Glance</h2>

        {/* Metrics */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          {!dashboardData ? (
            // Skeleton loading
            <>
              <div className="text-center">
                <div className="h-8 w-12 mx-auto bg-[#E5E7EB] rounded animate-pulse mb-1" />
                <div className="h-3 w-16 mx-auto bg-[#E5E7EB] rounded animate-pulse" />
              </div>
              <div className="text-center">
                <div className="h-8 w-12 mx-auto bg-[#E5E7EB] rounded animate-pulse mb-1" />
                <div className="h-3 w-16 mx-auto bg-[#E5E7EB] rounded animate-pulse" />
              </div>
              <div className="text-center">
                <div className="h-8 w-12 mx-auto bg-[#E5E7EB] rounded animate-pulse mb-1" />
                <div className="h-3 w-16 mx-auto bg-[#E5E7EB] rounded animate-pulse" />
              </div>
            </>
          ) : (
            <>
              <div className="text-center">
                <p className="text-2xl font-semibold text-[#1F2937]">
                  {dashboardMetrics?.activeJobs || 0}
                </p>
                <p className="text-xs text-[#6B7280] mt-1">Active Jobs</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-semibold text-[#1F2937]">
                  {(dashboardMetrics?.totalCandidates || 0).toLocaleString()}
                </p>
                <p className="text-xs text-[#6B7280] mt-1">Total Candidates</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-semibold text-[#1F2937]">
                  {dashboardMetrics?.newThisWeek || 0}
                </p>
                <p className="text-xs text-[#6B7280] mt-1">New This Week</p>
              </div>
            </>
          )}
        </div>

        {/* Approvals */}
        <div className="mb-6">
          <h3 className="text-sm font-medium text-[#1F2937] mb-3">Approvals</h3>
          <div className="space-y-2">
            {!dashboardData ? (
              // Skeleton loading
              <>
                <div className="flex items-center justify-between p-3 bg-[#F9FAFB] rounded-lg">
                  <div className="h-4 w-16 bg-[#E5E7EB] rounded animate-pulse" />
                  <div className="h-4 w-6 bg-[#E5E7EB] rounded animate-pulse" />
                </div>
                <div className="flex items-center justify-between p-3 bg-[#F9FAFB] rounded-lg">
                  <div className="h-4 w-12 bg-[#E5E7EB] rounded animate-pulse" />
                  <div className="h-4 w-6 bg-[#E5E7EB] rounded animate-pulse" />
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between p-3 bg-[#F9FAFB] rounded-lg hover:bg-[#F3F4F6] cursor-pointer">
                  <span className="text-sm text-[#1F2937]">Offers</span>
                  <span className="text-sm font-medium text-primary">
                    {dashboardApprovals?.offers || 0}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 bg-[#F9FAFB] rounded-lg hover:bg-[#F3F4F6] cursor-pointer">
                  <span className="text-sm text-[#1F2937]">Jobs</span>
                  <span className="text-sm font-medium text-primary">
                    {dashboardApprovals?.jobs || 0}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Upcoming Interviews */}
        <div>
          <h3 className="text-sm font-medium text-[#1F2937] mb-3">
            Upcoming Interviews
          </h3>
          <div className="space-y-3">
            {!interviewsData ? (
              // Skeleton loading state
              <>
                <InterviewSkeleton />
                <InterviewSkeleton />
                <InterviewSkeleton />
              </>
            ) : upcomingInterviews.length === 0 ? (
              <p className="text-xs text-[#6B7280] text-center py-4">No upcoming interviews</p>
            ) : (
              upcomingInterviews.map((interview) => {
                const candidateName = interview.application?.candidate?.fullName || "Unknown";
                const jobTitle = interview.application?.job?.title || "Unknown Position";
                const scheduledDate = new Date(interview.scheduledAt);
                const dateStr = scheduledDate.toLocaleDateString("en-US", { month: "long", day: "2-digit", year: "numeric" });
                const timeStr = scheduledDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
                const endTime = new Date(scheduledDate.getTime() + (interview.duration || 30) * 60000);
                const endTimeStr = endTime.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

                return (
                  <div
                    key={interview.id}
                    className="p-3 bg-[#F9FAFB] rounded-lg hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <div className="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center text-[10px] font-semibold">
                        {candidateName
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </div>
                      <span className="text-sm font-medium text-[#1F2937]">
                        {candidateName}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B7280]">for {jobTitle}</p>
                    <p className="text-xs text-[#6B7280] mt-1">{dateStr}</p>
                    <p className="text-xs text-[#6B7280]">{timeStr} - {endTimeStr}</p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Task Create Modal */}
      <TaskCreateModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        onSuccess={() => mutateTasks()}
      />
    </div>
  );
}
