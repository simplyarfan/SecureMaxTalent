/**
 * Reusable React Query hooks for API data fetching
 * Provides caching, optimistic updates, and loading states
 */

import { useQuery, useMutation, useQueryClient, UseQueryOptions } from "@tanstack/react-query";

// Types for API responses
export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface PaginationParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

// Generic fetch function with error handling
async function fetchApi<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    credentials: "include",
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "Request failed" }));
    throw new Error(error.error || "Request failed");
  }

  return response.json();
}

// Build URL with query params
function buildUrl(base: string, params: Record<string, any>): string {
  const url = new URL(base, window.location.origin);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  });
  return url.toString();
}

// Query Keys - centralized for cache invalidation
export const queryKeys = {
  candidates: {
    all: ["candidates"] as const,
    list: (params?: Record<string, any>) => ["candidates", "list", params] as const,
    detail: (id: string) => ["candidates", "detail", id] as const,
  },
  jobs: {
    all: ["jobs"] as const,
    list: (params?: Record<string, any>) => ["jobs", "list", params] as const,
    detail: (id: string) => ["jobs", "detail", id] as const,
    applicants: (jobId: string, params?: Record<string, any>) =>
      ["jobs", jobId, "applicants", params] as const,
  },
  applications: {
    all: ["applications"] as const,
    detail: (id: string) => ["applications", "detail", id] as const,
  },
  notifications: {
    all: ["notifications"] as const,
    unread: ["notifications", "unread"] as const,
  },
  dashboard: {
    stats: ["dashboard", "stats"] as const,
  },
};

// ============= CANDIDATES HOOKS =============

export interface CandidateFilters extends PaginationParams {
  search?: string;
  status?: string;
  location?: string;
  source?: string;
  jobId?: string;
}

export function useCandidates(filters: CandidateFilters = {}, options?: Partial<UseQueryOptions>) {
  return useQuery({
    queryKey: queryKeys.candidates.list(filters),
    queryFn: () => fetchApi<PaginatedResponse<any>>(buildUrl("/api/candidates", filters)),
    ...options,
  });
}

export function useCandidate(id: string, options?: Partial<UseQueryOptions>) {
  return useQuery({
    queryKey: queryKeys.candidates.detail(id),
    queryFn: () => fetchApi<{ success: boolean; data: any }>(`/api/candidates/${id}`),
    enabled: !!id,
    ...options,
  });
}

// ============= JOBS HOOKS =============

export interface JobFilters extends PaginationParams {
  search?: string;
  status?: string;
  department?: string;
}

export function useJobs(filters: JobFilters = {}, options?: Partial<UseQueryOptions>) {
  return useQuery({
    queryKey: queryKeys.jobs.list(filters),
    queryFn: () => fetchApi<PaginatedResponse<any>>(buildUrl("/api/jobs", filters)),
    ...options,
  });
}

export function useJob(id: string, options?: Partial<UseQueryOptions>) {
  return useQuery({
    queryKey: queryKeys.jobs.detail(id),
    queryFn: () => fetchApi<{ success: boolean; data: any }>(`/api/jobs/${id}`),
    enabled: !!id,
    ...options,
  });
}

export interface ApplicantFilters extends PaginationParams {
  status?: string;
}

export function useJobApplicants(
  jobId: string,
  filters: ApplicantFilters = {},
  options?: Partial<UseQueryOptions>
) {
  return useQuery({
    queryKey: queryKeys.jobs.applicants(jobId, filters),
    queryFn: () =>
      fetchApi<PaginatedResponse<any>>(buildUrl(`/api/jobs/${jobId}/applicants`, filters)),
    enabled: !!jobId,
    ...options,
  });
}

// ============= MUTATIONS =============

export function useCreateCandidate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: any) => {
      const response = await fetch("/api/candidates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to create candidate");
      }
      return response.json();
    },
    onSuccess: () => {
      // Invalidate candidates list to refetch
      queryClient.invalidateQueries({ queryKey: queryKeys.candidates.all });
    },
  });
}

export function useCreateJob() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: any) => {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to create job");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.jobs.all });
    },
  });
}

export function useUpdateApplicationStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ applicationId, status }: { applicationId: string; status: string }) => {
      const response = await fetch(`/api/applications/${applicationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to update status");
      }
      return response.json();
    },
    onSuccess: (_, { applicationId }) => {
      // Invalidate related queries
      queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.jobs.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.candidates.all });
    },
  });
}

// ============= NOTIFICATIONS =============

export function useNotifications(options?: Partial<UseQueryOptions>) {
  return useQuery({
    queryKey: queryKeys.notifications.all,
    queryFn: () => fetchApi<{ success: boolean; data: any[] }>("/api/notifications"),
    // Poll for new notifications every 30 seconds
    refetchInterval: 30 * 1000,
    ...options,
  });
}

// ============= DASHBOARD =============

export function useDashboardStats(options?: Partial<UseQueryOptions>) {
  return useQuery({
    queryKey: queryKeys.dashboard.stats,
    queryFn: () => fetchApi<{ success: boolean; data: any }>("/api/dashboard/stats"),
    // Dashboard stats can be cached longer
    staleTime: 5 * 60 * 1000,
    ...options,
  });
}

// ============= PREFETCH UTILITIES =============

export function usePrefetchCandidates() {
  const queryClient = useQueryClient();

  return (filters: CandidateFilters = {}) => {
    queryClient.prefetchQuery({
      queryKey: queryKeys.candidates.list(filters),
      queryFn: () => fetchApi<PaginatedResponse<any>>(buildUrl("/api/candidates", filters)),
    });
  };
}

export function usePrefetchJobs() {
  const queryClient = useQueryClient();

  return (filters: JobFilters = {}) => {
    queryClient.prefetchQuery({
      queryKey: queryKeys.jobs.list(filters),
      queryFn: () => fetchApi<PaginatedResponse<any>>(buildUrl("/api/jobs", filters)),
    });
  };
}
