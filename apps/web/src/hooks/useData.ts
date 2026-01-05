import useSWR from "swr";
import useSWRMutation from "swr/mutation";

// Generic API response type
interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
}

// Tasks hook
export function useTasks(filters?: { status?: string; priority?: string }) {
  const params = new URLSearchParams();
  if (filters?.status) params.set("status", filters.status);
  if (filters?.priority) params.set("priority", filters.priority);
  const queryString = params.toString();

  const { data, error, isLoading, mutate } = useSWR<ApiResponse<unknown[]>>(
    `/api/tasks${queryString ? `?${queryString}` : ""}`,
    {
      refreshInterval: 10000, // Refresh every 10 seconds
    }
  );

  return {
    tasks: data?.success ? data.data : [],
    isLoading,
    error,
    mutate,
  };
}

// Notifications hook with real-time updates
export function useNotifications(options?: { unreadOnly?: boolean; limit?: number }) {
  const params = new URLSearchParams();
  if (options?.unreadOnly) params.set("unread", "true");
  if (options?.limit) params.set("limit", options.limit.toString());
  const queryString = params.toString();

  const { data, error, isLoading, mutate } = useSWR<{
    success: boolean;
    data: unknown[];
    unreadCount: number;
  }>(`/api/notifications${queryString ? `?${queryString}` : ""}`, {
    refreshInterval: 15000, // Refresh every 15 seconds
  });

  return {
    notifications: data?.success ? data.data : [],
    unreadCount: data?.unreadCount || 0,
    isLoading,
    error,
    mutate,
  };
}

// Activities hook
export function useActivities(limit = 10) {
  const { data, error, isLoading, mutate } = useSWR<ApiResponse<unknown[]>>(
    `/api/activities?limit=${limit}`,
    {
      refreshInterval: 30000, // Refresh every 30 seconds
    }
  );

  return {
    activities: data?.success ? data.data : [],
    isLoading,
    error,
    mutate,
  };
}

// Interviews hook
export function useInterviews(filters?: {
  status?: string;
  applicationId?: string;
  upcoming?: boolean;
}) {
  const params = new URLSearchParams();
  if (filters?.status) params.set("status", filters.status);
  if (filters?.applicationId) params.set("applicationId", filters.applicationId);
  if (filters?.upcoming) params.set("upcoming", "true");
  const queryString = params.toString();

  const { data, error, isLoading, mutate } = useSWR<ApiResponse<unknown[]>>(
    `/api/interviews${queryString ? `?${queryString}` : ""}`,
    {
      refreshInterval: 30000, // Refresh every 30 seconds
    }
  );

  return {
    interviews: data?.success ? data.data : [],
    isLoading,
    error,
    mutate,
  };
}

// Candidates hook
export function useCandidates(filters?: {
  search?: string;
  source?: string;
  skills?: string[];
}) {
  const params = new URLSearchParams();
  if (filters?.search) params.set("search", filters.search);
  if (filters?.source) params.set("source", filters.source);
  if (filters?.skills?.length) params.set("skills", filters.skills.join(","));
  const queryString = params.toString();

  const { data, error, isLoading, mutate } = useSWR<ApiResponse<unknown[]>>(
    `/api/candidates${queryString ? `?${queryString}` : ""}`,
    {
      refreshInterval: 30000,
    }
  );

  return {
    candidates: data?.success ? data.data : [],
    isLoading,
    error,
    mutate,
  };
}

// Jobs hook
export function useJobs(filters?: {
  status?: string;
  department?: string;
  search?: string;
}) {
  const params = new URLSearchParams();
  if (filters?.status) params.set("status", filters.status);
  if (filters?.department) params.set("department", filters.department);
  if (filters?.search) params.set("search", filters.search);
  const queryString = params.toString();

  const { data, error, isLoading, mutate } = useSWR<ApiResponse<unknown[]>>(
    `/api/jobs${queryString ? `?${queryString}` : ""}`,
    {
      refreshInterval: 30000,
    }
  );

  return {
    jobs: data?.success ? data.data : [],
    isLoading,
    error,
    mutate,
  };
}

// Dashboard stats hook
export function useDashboardStats() {
  const { data, error, isLoading, mutate } = useSWR<{
    success: boolean;
    data: {
      activeJobs: number;
      totalCandidates: number;
      newThisWeek: number;
      pendingApprovals: number;
    };
  }>("/api/dashboard/stats", {
    refreshInterval: 60000, // Refresh every minute
  });

  return {
    stats: data?.success ? data.data : null,
    isLoading,
    error,
    mutate,
  };
}

// Generic mutation helper
async function sendRequest<T>(
  url: string,
  { arg }: { arg: { method: string; body?: unknown } }
): Promise<T> {
  const res = await fetch(url, {
    method: arg.method,
    headers: arg.body ? { "Content-Type": "application/json" } : undefined,
    body: arg.body ? JSON.stringify(arg.body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

// Task mutation hooks
export function useTaskMutation(taskId?: string) {
  const url = taskId ? `/api/tasks/${taskId}` : "/api/tasks";
  return useSWRMutation(url, sendRequest);
}

// Notification mutation hooks
export function useNotificationMutation(notificationId?: string) {
  const url = notificationId
    ? `/api/notifications/${notificationId}`
    : "/api/notifications";
  return useSWRMutation(url, sendRequest);
}
