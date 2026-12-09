"use client";

import { useState, useMemo, useEffect } from "react";
import { clsx } from "clsx";
import useSWR from "swr";
import {
  ClipboardList,
  Flag,
  ChevronDown,
  Plus,
  Check,
  Users,
  Calendar,
  FileCheck,
  UserCheck,
  UserCog,
  CheckCircle2,
  Circle,
} from "lucide-react";
import { TaskCreateModal } from "@/components/modals";
import { TaskSkeleton } from "@/components/ui/Skeleton";
import { useUser } from "@/contexts/UserContext";
import {
  useTasks,
  filterTasksByOwnership,
  getOverdueTasksCount,
  canUserToggleTask,
  type Task,
} from "@/hooks/useTasks";
import {
  DashboardGreeting,
  DashboardGreetingSkeleton,
  QuickActions,
  HiringPipeline,
  HiringPipelineSkeleton,
  WeeklyPerformance,
  WeeklyPerformanceSkeleton,
  UpcomingInterviews,
  UpcomingInterviewsSkeleton,
  SuggestedTasks,
} from "@/components/dashboard";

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
    upcomingInterviews: Array<{
      id: string;
      candidateName: string;
      jobTitle: string;
      scheduledAt: string;
      duration: number;
    }>;
    pipeline: {
      new: number;
      screening: number;
      interview: number;
      offer: number;
      hired: number;
      rejected: number;
    };
    weeklyPerformance: {
      candidatesAdded: { current: number; change: number | null };
      interviewsScheduled: { current: number; change: number | null };
      offersExtended: { current: number; change: number | null };
      hiresMade: { current: number; change: number | null };
    };
    todaysFocus: {
      items?: Array<{
        id: string;
        type: "overdue" | "interview" | "review" | "approval" | "action" | "followup" | "pipeline";
        count: number;
        label: string;
        href: string;
        priority?: "high" | "medium" | "low";
        description?: string;
      }>;
      overdueTasks: number;
      interviewsToday: number;
      pendingReviews: number;
      pendingApprovals: number;
    };
    suggestedTasks?: Array<{
      id: string;
      type: string;
      title: string;
      description: string;
      href: string;
      priority: "high" | "medium" | "low";
      candidates?: Array<{
        id: string;
        applicationId: string;
        jobId?: string;
        name: string;
        jobTitle: string;
      }>;
    }>;
  };
}

export default function DashboardClient() {
  const { user } = useUser(); // Get user for role checking
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [taskFilter, setTaskFilter] = useState<"all" | "pending" | "completed" | "assigned">("pending");

  // Fetch tasks with real-time polling (10 second interval)
  const {
    tasks: allTasks,
    isLoading: tasksLoading,
    toggleTaskStatus: handleToggleTask,
    refresh: refreshTasks,
  } = useTasks();

  // Fetch dashboard data
  const { data: dashboardData } = useSWR<DashboardResponse>(
    "/api/dashboard",
    {
      refreshInterval: 60000, // 60s polling (was 30s — dashboard data is cached for 10min)
    }
  );

  const isLoading = !dashboardData;
  const dashboard = dashboardData?.success ? dashboardData.data : null;

  // Separate tasks using the hook helper
  const { myTasks, tasksAssignedByMe } = filterTasksByOwnership(allTasks, user?.id || "");

  const filteredTasks = (() => {
    if (taskFilter === "assigned") return tasksAssignedByMe;
    if (taskFilter === "pending") return myTasks.filter((t) => t.status !== "COMPLETED");
    if (taskFilter === "completed") return myTasks.filter((t) => t.status === "COMPLETED");
    return myTasks; // "all" shows all my tasks
  })();

  // Calculate overdue tasks for greeting using hook helper
  const overdueTasks = getOverdueTasksCount(allTasks, user?.id || "");

  // Get today's date for display - defer to client to avoid hydration mismatch
  const [todayFormatted, setTodayFormatted] = useState("");
  useEffect(() => {
    setTodayFormatted(
      new Date().toLocaleDateString("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
      })
    );
  }, []);

  // Toggle task status using the hook
  const toggleTaskStatus = (taskId: string, currentStatus: string) => {
    const task = allTasks.find((t) => t.id === taskId);
    if (!task || !canUserToggleTask(task, user?.id || "")) return;
    handleToggleTask(taskId, currentStatus);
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

  // Transform data for widgets
  const pipelineStages = useMemo(() => dashboard
    ? [
        { name: "New", count: dashboard.pipeline.new, color: "text-cyan-600", bgColor: "bg-cyan-100" },
        { name: "Screening", count: dashboard.pipeline.screening, color: "text-blue-600", bgColor: "bg-blue-100" },
        { name: "Interview", count: dashboard.pipeline.interview, color: "text-purple-600", bgColor: "bg-purple-100" },
        { name: "Offer", count: dashboard.pipeline.offer, color: "text-amber-600", bgColor: "bg-amber-100" },
        { name: "Hired", count: dashboard.pipeline.hired, color: "text-emerald-700", bgColor: "bg-emerald-100" },
        { name: "Rejected", count: dashboard.pipeline.rejected || 0, color: "text-red-600", bgColor: "bg-red-100" },
      ]
    : [], [dashboard]);

  const performanceMetrics = useMemo(() => dashboard
    ? [
        {
          id: "candidates",
          label: "Candidates Added",
          value: dashboard.weeklyPerformance.candidatesAdded.current,
          change: dashboard.weeklyPerformance.candidatesAdded.change,
          icon: Users,
          color: "bg-blue-50 text-blue-600",
        },
        {
          id: "interviews",
          label: "Interviews Scheduled",
          value: dashboard.weeklyPerformance.interviewsScheduled.current,
          change: dashboard.weeklyPerformance.interviewsScheduled.change,
          icon: Calendar,
          color: "bg-purple-50 text-purple-600",
        },
        {
          id: "offers",
          label: "Offers Extended",
          value: dashboard.weeklyPerformance.offersExtended.current,
          change: dashboard.weeklyPerformance.offersExtended.change,
          icon: FileCheck,
          color: "bg-amber-50 text-amber-600",
        },
        {
          id: "hires",
          label: "Hires Made",
          value: dashboard.weeklyPerformance.hiresMade?.current ?? 0,
          change: dashboard.weeklyPerformance.hiresMade ? dashboard.weeklyPerformance.hiresMade.change : 0,
          icon: UserCheck,
          color: "bg-emerald-50 text-emerald-700",
        },
      ]
    : [], [dashboard]);

  return (
    <div className="min-h-[calc(100vh-56px)] bg-gray-50">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Greeting */}
        {isLoading ? (
          <DashboardGreetingSkeleton />
        ) : (
          <DashboardGreeting
            interviewsToday={dashboard?.todaysFocus.interviewsToday || 0}
            tasksOverdue={overdueTasks}
            pendingActions={dashboard?.suggestedTasks?.length || 0}
          />
        )}

        {/* Quick Actions */}
        <QuickActions />

        {/* Tasks Section - Right after Quick Actions as requested */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 mb-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <div className="flex items-center gap-2 whitespace-nowrap">
                <h3 className="text-sm font-semibold text-gray-800">My Tasks</h3>
                <span className="text-xs text-gray-500" suppressHydrationWarning>· {todayFormatted}</span>
              </div>
              <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
                <button
                  onClick={() => setTaskFilter("pending")}
                  className={clsx(
                    "px-3 py-1 text-xs font-medium rounded-md transition-colors",
                    taskFilter === "pending"
                      ? "bg-white text-gray-800 shadow-sm"
                      : "text-gray-500 hover:text-gray-800"
                  )}
                  suppressHydrationWarning
                >
                  Pending ({myTasks.filter((t) => t.status !== "COMPLETED").length + (dashboard?.suggestedTasks?.length || 0)})
                </button>
                <button
                  onClick={() => setTaskFilter("completed")}
                  className={clsx(
                    "px-3 py-1 text-xs font-medium rounded-md transition-colors",
                    taskFilter === "completed"
                      ? "bg-white text-gray-800 shadow-sm"
                      : "text-gray-500 hover:text-gray-800"
                  )}
                >
                  Completed
                </button>
                <button
                  onClick={() => setTaskFilter("all")}
                  className={clsx(
                    "px-3 py-1 text-xs font-medium rounded-md transition-colors",
                    taskFilter === "all"
                      ? "bg-white text-gray-800 shadow-sm"
                      : "text-gray-500 hover:text-gray-800"
                  )}
                >
                  All
                </button>
                {/* Assigned tab - always show for admins and hiring managers who can assign tasks */}
                {(user?.role === "ADMIN" || user?.role === "HIRING_MANAGER") && (
                  <button
                    onClick={() => setTaskFilter("assigned")}
                    className={clsx(
                      "px-3 py-1 text-xs font-medium rounded-md transition-colors flex items-center gap-1",
                      taskFilter === "assigned"
                        ? "bg-white text-gray-800 shadow-sm"
                        : "text-gray-500 hover:text-gray-800"
                    )}
                    suppressHydrationWarning
                  >
                    <UserCog className="w-3 h-3" />
                    Assigned ({tasksAssignedByMe.length})
                  </button>
                )}
              </div>
            </div>
            <button
              onClick={() => setIsTaskModalOpen(true)}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover"
            >
              <Plus className="w-4 h-4" />
              Add Task
            </button>
          </div>

          {/* Task List */}
          <div className="space-y-2">
            {(tasksLoading && allTasks.length === 0) || !dashboardData ? (
              <>
                <TaskSkeleton />
                <TaskSkeleton />
                <TaskSkeleton />
              </>
            ) : taskFilter === "assigned" ? (
              /* Assigned Tasks View - with completed/incomplete sections */
              <div className="space-y-4">
                {/* Incomplete tasks assigned by me */}
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Circle className="w-4 h-4 text-amber-500" />
                    <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                      In Progress ({tasksAssignedByMe.filter((t) => t.status !== "COMPLETED").length})
                    </span>
                  </div>
                  {tasksAssignedByMe.filter((t) => t.status !== "COMPLETED").length === 0 ? (
                    <p className="text-sm text-gray-400 pl-6">No pending assigned tasks</p>
                  ) : (
                    <div className="space-y-2">
                      {tasksAssignedByMe.filter((t) => t.status !== "COMPLETED").map((task) => {
                        const dueDate = formatDueDate(task.dueDate);
                        const isOverdue = task.dueDate && new Date(task.dueDate) < new Date();
                        return (
                          <div
                            key={task.id}
                            className="flex items-start gap-3 p-3 rounded-lg border border-gray-200 hover:border-gray-300 transition-colors"
                          >
                            <div className="w-5 h-5 rounded border-2 border-gray-300 flex items-center justify-center flex-shrink-0 opacity-50 cursor-not-allowed" title="Only the assignee can complete this task" />
                            <div className={clsx("w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0", task.flagged ? "bg-primary-100 text-primary-600" : "bg-blue-100 text-blue-600")}>
                              <ClipboardList className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm text-gray-800">{task.title}</p>
                              {task.description && (
                                <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{task.description}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-3 flex-shrink-0">
                              {task.flagged && <Flag className="w-3.5 h-3.5 text-red-500" fill="#EF4444" />}
                              {dueDate && (
                                <span className={clsx("flex items-center gap-1 text-xs", isOverdue ? "text-red-500 font-medium" : "text-gray-500")}>
                                  <Calendar className="w-3 h-3" />
                                  {dueDate}
                                </span>
                              )}
                              {task.assignee && (
                                <span className="text-xs text-gray-500">
                                  Assigned to: <span className="font-medium text-gray-700">{task.assignee.fullName}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Completed tasks assigned by me */}
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                      Completed ({tasksAssignedByMe.filter((t) => t.status === "COMPLETED").length})
                    </span>
                  </div>
                  {tasksAssignedByMe.filter((t) => t.status === "COMPLETED").length === 0 ? (
                    <p className="text-sm text-gray-400 pl-6">No completed assigned tasks</p>
                  ) : (
                    <div className="space-y-2">
                      {tasksAssignedByMe.filter((t) => t.status === "COMPLETED").map((task) => (
                        <div
                          key={task.id}
                          className="flex items-start gap-3 p-3 rounded-lg border border-gray-200 opacity-60"
                        >
                          <div className="w-5 h-5 rounded border-2 bg-emerald-500 border-emerald-500 text-white flex items-center justify-center flex-shrink-0">
                            <Check className="w-3 h-3" />
                          </div>
                          <div className={clsx("w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-blue-100 text-blue-600")}>
                            <ClipboardList className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-gray-400 line-through">{task.title}</p>
                            {task.description && (
                              <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">{task.description}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-3 flex-shrink-0">
                            {task.assignee && (
                              <span className="text-xs text-gray-400">
                                Completed by: <span className="font-medium">{task.assignee.fullName}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : taskFilter === "completed" && filteredTasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <ClipboardList className="w-10 h-10 text-gray-400 mb-2" />
                <p className="text-sm text-gray-500">No completed tasks yet</p>
              </div>
            ) : (
              <>
                {/* User tasks FIRST */}
                {filteredTasks.length === 0 && taskFilter === "pending" && (!dashboard?.suggestedTasks || dashboard.suggestedTasks.length === 0) ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <ClipboardList className="w-10 h-10 text-gray-400 mb-2" />
                    <p className="text-sm text-gray-500">No pending tasks</p>
                  </div>
                ) : filteredTasks.length === 0 && taskFilter === "all" ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <ClipboardList className="w-10 h-10 text-gray-400 mb-2" />
                    <p className="text-sm text-gray-500">No tasks yet</p>
                  </div>
                ) : (
                  filteredTasks.slice(0, 5).map((task) => {
                    const dueDate = formatDueDate(task.dueDate);
                    const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== "COMPLETED";
                    const isCompleted = task.status === "COMPLETED";
                    const canToggle = canUserToggleTask(task, user?.id || "");

                    return (
                      <div
                        key={task.id}
                        className={clsx(
                          "flex items-start gap-3 p-3 rounded-lg border border-gray-200 hover:border-gray-300 transition-colors",
                          isCompleted && "opacity-60"
                        )}
                      >
                        <button
                          onClick={() => canToggle && toggleTaskStatus(task.id, task.status)}
                          disabled={!canToggle}
                          className={clsx(
                            "w-5 h-5 rounded border-2 flex items-center justify-center transition-colors flex-shrink-0 mt-0.5",
                            isCompleted
                              ? "bg-primary border-primary text-white"
                              : canToggle
                                ? "border-gray-300 hover:border-primary cursor-pointer"
                                : "border-gray-300 opacity-50 cursor-not-allowed"
                          )}
                          title={!canToggle ? "Only the assignee can complete this task" : undefined}
                        >
                          {isCompleted && <Check className="w-3 h-3" />}
                        </button>

                        <div
                          className={clsx(
                            "w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0",
                            task.flagged ? "bg-primary-100 text-primary-600" : "bg-blue-100 text-blue-600"
                          )}
                        >
                          <ClipboardList className="w-4 h-4" />
                        </div>

                        <div className="flex-1 min-w-0">
                          <p className={clsx("text-sm", isCompleted ? "text-gray-400 line-through" : "text-gray-800")}>
                            {task.title}
                          </p>
                          {task.description && (
                            <p className={clsx("text-xs mt-0.5 line-clamp-2", isCompleted ? "text-gray-400" : "text-gray-500")}>
                              {task.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-3 flex-shrink-0">
                          {task.flagged && !isCompleted && (
                            <Flag
                              className="w-3.5 h-3.5 text-red-500"
                              fill="#EF4444"
                            />
                          )}

                          {dueDate && !isCompleted && (
                            <span
                              className={clsx(
                                "flex items-center gap-1 text-xs",
                                isOverdue ? "text-red-500 font-medium" : "text-gray-500"
                              )}
                            >
                              <Calendar className="w-3 h-3" />
                              {dueDate}
                            </span>
                          )}

                          {/* Show "Assigned to" when I created a task for someone else */}
                          {task.assignee && task.assignee.id !== user?.id && task.createdBy.id === user?.id && (
                            <span className="text-xs text-gray-500">
                              Assigned to: <span className="font-medium text-gray-700">{task.assignee.fullName}</span>
                            </span>
                          )}

                          {/* Show "Assigned by" when someone else assigned a task to me */}
                          {task.assignee?.id === user?.id && task.createdBy.id !== user?.id && (
                            <span className="text-xs text-gray-500">
                              Assigned by: <span className="font-medium text-gray-700">{task.createdBy.fullName}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {filteredTasks.length > 5 && (
                  <a
                    href="/tasks"
                    className="block text-center text-sm text-primary hover:text-primary-hover font-medium py-2"
                  >
                    View all {filteredTasks.length} tasks →
                  </a>
                )}

                {/* Suggested tasks AFTER user tasks (in pending view only) */}
                {taskFilter === "pending" && dashboard?.suggestedTasks && dashboard.suggestedTasks.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <SuggestedTasks tasks={dashboard.suggestedTasks} />
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Widgets Grid - Fixed height row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-6 xl:h-[340px]">
          {/* Hiring Pipeline - Takes 2 columns on xl */}
          <div className="xl:col-span-2 h-full">
            {isLoading ? (
              <HiringPipelineSkeleton />
            ) : (
              <HiringPipeline stages={pipelineStages} />
            )}
          </div>

          {/* Upcoming Interviews */}
          <div className="h-full">
            {isLoading ? (
              <UpcomingInterviewsSkeleton />
            ) : (
              <UpcomingInterviews interviews={dashboard?.upcomingInterviews || []} />
            )}
          </div>

          {/* Weekly Performance */}
          <div className="h-full">
            {isLoading ? (
              <WeeklyPerformanceSkeleton />
            ) : (
              <WeeklyPerformance metrics={performanceMetrics} />
            )}
          </div>

        </div>
      </div>

      {/* Modals */}
      <TaskCreateModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        onSuccess={() => refreshTasks()}
      />

    </div>
  );
}
