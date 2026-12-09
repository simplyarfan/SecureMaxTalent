"use client";

import { useCallback } from "react";
import useSWR from "swr";
import { describeDueDate } from "@/lib/shared-utils";

const TASKS_POLL_INTERVAL = 10000; // 10 seconds

interface Task {
  id: string;
  title: string;
  description: string | null;
  flagged: boolean;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  dueDate: string | null;
  createdAt: string;
  completedAt: string | null;
  relatedType?: string | null;
  relatedId?: string | null;
  assignee?: { id: string; fullName: string; avatarUrl: string | null } | null;
  createdBy: { id: string; fullName: string; avatarUrl: string | null };
}

interface TasksResponse {
  success: boolean;
  data: Task[];
}

export interface TaskFilters {
  type?: "my" | "assigned_to_me" | "assigned_by_me" | "all";
  status?: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  flagged?: boolean;
}

/**
 * Hook to fetch and manage tasks with real-time polling.
 * Uses the global SWR fetcher (returns full {success, data} response)
 * so the cache format matches what DataGate preloads.
 */
export function useTasks(filters: TaskFilters = {}, enabled: boolean = true, initialData?: TasksResponse | null) {
  // Build query params
  const queryParams = new URLSearchParams();
  if (filters.type) queryParams.set("type", filters.type);
  if (filters.status) queryParams.set("status", filters.status);
  if (filters.flagged) queryParams.set("flagged", "true");

  const queryString = queryParams.toString();
  const url = `/api/tasks${queryString ? `?${queryString}` : ""}`;

  // Use global SWR fetcher (no custom fetcher) — stores full {success, data} response
  const { data: response, error, isLoading, mutate } = useSWR<TasksResponse>(
    enabled ? url : null,
    {
      refreshInterval: TASKS_POLL_INTERVAL,
      dedupingInterval: 2000,
      revalidateOnReconnect: true,
      fallbackData: initialData || undefined,
    }
  );

  // Extract tasks array from the standard API response
  // Guard against stale localStorage cache that may have old data formats
  const tasks: Task[] = response?.success && Array.isArray(response.data) ? response.data : [];

  // Toggle task status
  const toggleTaskStatus = useCallback(
    async (taskId: string, currentStatus: string) => {
      const newStatus = currentStatus === "COMPLETED" ? "PENDING" : "COMPLETED";

      // Optimistic update — mutate the full response shape
      mutate(
        (prev) =>
          prev
            ? {
                ...prev,
                data: prev.data.map((t) =>
                  t.id === taskId
                    ? {
                        ...t,
                        status: newStatus as Task["status"],
                        completedAt: newStatus === "COMPLETED" ? new Date().toISOString() : null,
                      }
                    : t
                ),
              }
            : prev,
        false
      );

      try {
        const res = await fetch(`/api/tasks/${taskId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        });

        if (!res.ok) throw new Error("Failed to update task");
        mutate();
      } catch (err) {
        console.error("Error updating task:", err);
        mutate();
      }
    },
    [mutate]
  );

  // Create a new task
  const createTask = useCallback(
    async (taskData: {
      title: string;
      description?: string;
      dueDate?: string;
      flagged?: boolean;
      assigneeId?: string;
    }) => {
      try {
        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(taskData),
        });

        const result = await res.json();

        if (!res.ok || !result.success) {
          throw new Error(result.error || "Failed to create task");
        }

        mutate();
        return { success: true, data: result.data };
      } catch (err) {
        console.error("Error creating task:", err);
        return { success: false, error: err instanceof Error ? err.message : "Failed to create task" };
      }
    },
    [mutate]
  );

  // Delete a task
  const deleteTask = useCallback(
    async (taskId: string) => {
      // Optimistic removal
      mutate(
        (prev) =>
          prev ? { ...prev, data: prev.data.filter((t) => t.id !== taskId) } : prev,
        false
      );

      try {
        const res = await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Failed to delete task");
        mutate();
        return { success: true };
      } catch (err) {
        console.error("Error deleting task:", err);
        mutate();
        return { success: false, error: err instanceof Error ? err.message : "Failed to delete task" };
      }
    },
    [mutate]
  );

  // Update task properties
  const updateTask = useCallback(
    async (
      taskId: string,
      updates: Partial<{
        title: string;
        description: string;
        dueDate: string | null;
        flagged: boolean;
        status: Task["status"];
      }>
    ) => {
      // Optimistic update
      mutate(
        (prev) =>
          prev
            ? { ...prev, data: prev.data.map((t) => (t.id === taskId ? { ...t, ...updates } : t)) }
            : prev,
        false
      );

      try {
        const res = await fetch(`/api/tasks/${taskId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updates),
        });

        if (!res.ok) throw new Error("Failed to update task");
        mutate();
        return { success: true };
      } catch (err) {
        console.error("Error updating task:", err);
        mutate();
        return { success: false, error: err instanceof Error ? err.message : "Failed to update task" };
      }
    },
    [mutate]
  );

  return {
    tasks,
    isLoading,
    error,
    refresh: mutate,
    toggleTaskStatus,
    createTask,
    deleteTask,
    updateTask,
  };
}

/**
 * Get overdue tasks count for a specific user
 * Only counts tasks where the user is the CREATOR (not assignee)
 */
export function getOverdueTasksCount(tasks: Task[], userId: string): number {
  if (!Array.isArray(tasks)) return 0;
  return tasks.filter(
    (t) =>
      t.dueDate &&
      describeDueDate(t.dueDate)?.isOverdue &&
      t.status !== "COMPLETED" &&
      t.createdBy.id === userId
  ).length;
}

/**
 * Filter tasks by ownership
 */
export function filterTasksByOwnership(
  tasks: Task[],
  userId: string
): {
  myTasks: Task[];
  tasksAssignedByMe: Task[];
  tasksAssignedToMe: Task[];
} {
  // Safety guard against non-array data (e.g. stale cache)
  if (!Array.isArray(tasks)) {
    return { myTasks: [], tasksAssignedByMe: [], tasksAssignedToMe: [] };
  }
  const myTasks = tasks.filter((task) => {
    return (
      task.assignee?.id === userId ||
      (task.createdBy.id === userId && !task.assignee) ||
      (task.createdBy.id === userId && task.assignee?.id === userId)
    );
  });

  const tasksAssignedByMe = tasks.filter((task) => {
    return task.createdBy.id === userId && task.assignee && task.assignee.id !== userId;
  });

  const tasksAssignedToMe = tasks.filter((task) => {
    return task.assignee?.id === userId && task.createdBy.id !== userId;
  });

  return { myTasks, tasksAssignedByMe, tasksAssignedToMe };
}

/**
 * Check if current user can toggle a task's status
 */
export function canUserToggleTask(task: Task, userId: string): boolean {
  if (task.assignee?.id === userId) return true;
  if (task.createdBy.id === userId && !task.assignee) return true;
  if (task.createdBy.id === userId && task.assignee?.id === userId) return true;
  return false;
}

export type { Task, TasksResponse };
