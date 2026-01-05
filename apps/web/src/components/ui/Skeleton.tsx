import { clsx } from "clsx";

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      className={clsx(
        "animate-pulse rounded-md bg-[#E5E7EB]",
        className
      )}
    />
  );
}

// Task skeleton for dashboard
export function TaskSkeleton() {
  return (
    <div className="flex items-center gap-4 p-4 bg-white border border-[#E5E7EB] rounded-lg">
      <Skeleton className="w-5 h-5 rounded" />
      <Skeleton className="w-9 h-9 rounded-lg" />
      <div className="flex-1 min-w-0">
        <Skeleton className="h-4 w-3/4 mb-2" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      <Skeleton className="w-16 h-4" />
    </div>
  );
}

// Candidate row skeleton
export function CandidateRowSkeleton() {
  return (
    <tr className="border-b border-[#E5E7EB]">
      <td className="py-4 pr-4">
        <Skeleton className="w-5 h-5" />
      </td>
      <td className="py-4 pr-4">
        <div className="flex items-center gap-3">
          <Skeleton className="w-10 h-10 rounded-full" />
          <div>
            <Skeleton className="h-4 w-32 mb-1" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
      </td>
      <td className="py-4 pr-4">
        <Skeleton className="h-6 w-20 rounded-full" />
      </td>
      <td className="py-4 pr-4">
        <Skeleton className="h-4 w-28" />
      </td>
      <td className="py-4 pr-4">
        <Skeleton className="h-4 w-20" />
      </td>
      <td className="py-4 pr-4">
        <div className="flex gap-1">
          <Skeleton className="h-5 w-12 rounded" />
          <Skeleton className="h-5 w-14 rounded" />
        </div>
      </td>
      <td className="py-4">
        <Skeleton className="h-4 w-16" />
      </td>
    </tr>
  );
}

// Job card skeleton
export function JobCardSkeleton() {
  return (
    <div className="flex items-center gap-4 p-4 bg-white border border-[#E5E7EB] rounded-lg hover:shadow-sm">
      <Skeleton className="w-10 h-10 rounded-lg" />
      <div className="flex-1 min-w-0">
        <Skeleton className="h-4 w-48 mb-2" />
        <Skeleton className="h-3 w-32" />
      </div>
      <div className="flex items-center gap-6">
        {[...Array(6)].map((_, i) => (
          <Skeleton key={i} className="w-8 h-8" />
        ))}
      </div>
      <Skeleton className="w-20 h-6 rounded-full" />
    </div>
  );
}

// Activity skeleton
export function ActivitySkeleton() {
  return (
    <div className="flex items-start gap-3 p-4 bg-white border border-[#E5E7EB] rounded-lg">
      <Skeleton className="w-8 h-8 rounded-full" />
      <div className="flex-1">
        <Skeleton className="h-4 w-3/4 mb-2" />
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
  );
}

// Notification item skeleton
export function NotificationSkeleton() {
  return (
    <div className="flex items-start gap-3 p-4 border-b border-[#E5E7EB]">
      <Skeleton className="w-6 h-6 rounded" />
      <div className="flex-1">
        <Skeleton className="h-4 w-3/4 mb-2" />
        <Skeleton className="h-3 w-full mb-1" />
        <Skeleton className="h-3 w-16" />
      </div>
    </div>
  );
}

// Interview sidebar skeleton
export function InterviewSkeleton() {
  return (
    <div className="p-3 bg-[#F9FAFB] rounded-lg">
      <div className="flex items-center gap-2 mb-1">
        <Skeleton className="w-6 h-6 rounded-full" />
        <Skeleton className="h-4 w-24" />
      </div>
      <Skeleton className="h-3 w-32 mb-1" />
      <Skeleton className="h-3 w-28 mb-1" />
      <Skeleton className="h-3 w-24" />
    </div>
  );
}

// Job row skeleton for jobs table
export function JobRowSkeleton() {
  return (
    <tr className="border-b border-[#E5E7EB]">
      {/* Job Info */}
      <td className="px-4 py-4">
        <Skeleton className="h-4 w-48 mb-2" />
        <Skeleton className="h-3 w-24 mb-2" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 w-24" />
        </div>
      </td>
      {/* Created By */}
      <td className="px-4 py-4">
        <Skeleton className="h-4 w-28" />
      </td>
      {/* Department */}
      <td className="px-4 py-4">
        <Skeleton className="h-4 w-24" />
      </td>
      {/* Pipeline Numbers (6 columns) */}
      <td className="px-3 py-4 text-center"><Skeleton className="h-4 w-6 mx-auto" /></td>
      <td className="px-3 py-4 text-center"><Skeleton className="h-4 w-6 mx-auto" /></td>
      <td className="px-3 py-4 text-center"><Skeleton className="h-4 w-6 mx-auto" /></td>
      <td className="px-3 py-4 text-center"><Skeleton className="h-4 w-6 mx-auto" /></td>
      <td className="px-3 py-4 text-center"><Skeleton className="h-4 w-6 mx-auto" /></td>
      <td className="px-3 py-4 text-center"><Skeleton className="h-4 w-6 mx-auto" /></td>
      {/* Actions */}
      <td className="px-2 py-4">
        <div className="flex items-center gap-1">
          <Skeleton className="w-6 h-6 rounded" />
          <Skeleton className="w-6 h-6 rounded" />
        </div>
      </td>
    </tr>
  );
}

// Job detail page skeleton
export function JobDetailSkeleton() {
  return (
    <div className="min-h-[calc(100vh-56px)] bg-white">
      {/* Header */}
      <div className="border-b border-[#E5E7EB] px-6 py-4">
        <div className="flex items-center gap-3 mb-4">
          <Skeleton className="w-8 h-8 rounded-lg" />
          <div className="flex-1">
            <div className="flex items-center gap-3">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-4 w-24" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="w-20 h-8 rounded-md" />
            <Skeleton className="w-16 h-8 rounded-md" />
            <Skeleton className="w-8 h-8 rounded-md" />
          </div>
        </div>
        {/* Job meta */}
        <div className="flex items-center gap-3 mb-6">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-36" />
        </div>
        {/* Pipeline metrics */}
        <div className="flex items-center gap-2">
          {[...Array(7)].map((_, i) => (
            <Skeleton key={i} className="h-10 w-24 rounded-md" />
          ))}
        </div>
      </div>
      {/* Tabs */}
      <div className="border-b border-[#E5E7EB] px-6">
        <div className="flex items-center gap-6 py-3">
          {[...Array(7)].map((_, i) => (
            <Skeleton key={i} className="h-4 w-20" />
          ))}
        </div>
      </div>
      {/* Content */}
      <div className="p-6">
        <div className="mb-4">
          <Skeleton className="h-10 w-80 mb-4 rounded-md" />
          <div className="flex gap-2">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-8 w-20 rounded-full" />
            ))}
          </div>
        </div>
        <Skeleton className="h-4 w-48 mb-4" />
        {/* Applicants table skeleton */}
        <div className="border border-[#E5E7EB] rounded-lg overflow-hidden">
          <div className="p-4 border-b border-[#E5E7EB]">
            <div className="flex gap-4">
              <Skeleton className="w-4 h-4" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-16" />
            </div>
          </div>
          {[...Array(5)].map((_, i) => (
            <div key={i} className="flex items-center gap-4 p-4 border-b border-[#E5E7EB]">
              <Skeleton className="w-4 h-4" />
              <Skeleton className="w-10 h-10 rounded-full" />
              <div className="flex-1">
                <Skeleton className="h-4 w-32 mb-1" />
                <Skeleton className="h-3 w-40" />
              </div>
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-4 w-16" />
              <div className="flex gap-0.5">
                {[...Array(5)].map((_, j) => (
                  <Skeleton key={j} className="w-4 h-4" />
                ))}
              </div>
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Candidate detail page skeleton
export function CandidateDetailSkeleton() {
  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#F9FAFB]">
      {/* Header */}
      <div className="bg-white border-b border-[#E5E7EB] px-6 py-4">
        <div className="flex items-center gap-4 mb-4">
          <Skeleton className="w-8 h-8 rounded-lg" />
          <div className="flex items-center gap-4 flex-1">
            <Skeleton className="w-14 h-14 rounded-full" />
            <div>
              <Skeleton className="h-6 w-40 mb-2" />
              <Skeleton className="h-4 w-56" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="w-20 h-9 rounded-lg" />
            <Skeleton className="w-24 h-9 rounded-lg" />
            <Skeleton className="w-9 h-9 rounded-lg" />
          </div>
        </div>
        {/* Pipeline */}
        <div className="flex justify-center gap-0 mt-4">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-8 w-28 first:rounded-l-full last:rounded-r-full" />
          ))}
        </div>
      </div>
      {/* Content */}
      <div className="flex">
        {/* Main Content */}
        <div className="flex-1 p-6 max-w-3xl">
          {/* Tabs */}
          <div className="flex gap-6 border-b border-[#E5E7EB] mb-6 pb-3">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-4 w-20" />
            ))}
          </div>
          {/* Skills */}
          <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 mb-4">
            <Skeleton className="h-4 w-16 mb-3" />
            <div className="flex flex-wrap gap-2">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-7 w-20 rounded-full" />
              ))}
            </div>
          </div>
          {/* Timeline */}
          <div className="bg-white border border-[#E5E7EB] rounded-lg p-4">
            <Skeleton className="h-4 w-20 mb-3" />
            {[...Array(3)].map((_, i) => (
              <div key={i} className="flex gap-3 mb-3">
                <Skeleton className="w-8 h-8 rounded-full" />
                <div>
                  <Skeleton className="h-4 w-48 mb-1" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        </div>
        {/* Sidebar */}
        <div className="w-[340px] p-6 border-l border-[#E5E7EB] bg-white">
          <div className="flex items-center gap-3 mb-4">
            <Skeleton className="w-12 h-12 rounded-full" />
            <div>
              <Skeleton className="h-4 w-32 mb-1" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
          <div className="space-y-2 mb-4">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-28" />
          </div>
          <Skeleton className="h-16 w-full rounded-lg mb-4" />
          <Skeleton className="h-10 w-full rounded-lg mb-2" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}

// Community card skeleton
export function CommunityCardSkeleton() {
  return (
    <div className="border border-[#E5E7EB] rounded-lg p-4">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <Skeleton className="w-10 h-10 rounded-lg" />
          <div>
            <Skeleton className="h-4 w-32 mb-1" />
            <Skeleton className="h-3 w-20" />
          </div>
        </div>
        <Skeleton className="w-6 h-6 rounded" />
      </div>
      <Skeleton className="h-3 w-full mb-2" />
      <Skeleton className="h-3 w-3/4 mb-3" />
      <div className="flex -space-x-2">
        {[...Array(4)].map((_, i) => (
          <Skeleton key={i} className="w-8 h-8 rounded-full border-2 border-white" />
        ))}
      </div>
    </div>
  );
}

// Analytics metric card skeleton
export function MetricCardSkeleton() {
  return (
    <div className="border border-[#E5E7EB] rounded-lg p-4">
      <div className="flex items-start justify-between mb-2">
        <Skeleton className="w-10 h-10 rounded-lg" />
        <Skeleton className="w-12 h-4" />
      </div>
      <Skeleton className="h-8 w-20 mb-1" />
      <Skeleton className="h-4 w-28 mb-1" />
      <Skeleton className="h-3 w-24" />
    </div>
  );
}

// Analytics page skeleton
export function AnalyticsPageSkeleton() {
  return (
    <div className="flex min-h-[calc(100vh-56px)]">
      {/* Sidebar */}
      <aside className="w-56 border-r border-[#E5E7EB] bg-[#F9FAFB] p-4">
        <Skeleton className="h-3 w-20 mb-3" />
        <div className="space-y-1">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-lg" />
          ))}
        </div>
      </aside>
      {/* Main Content */}
      <main className="flex-1 p-6 bg-white">
        <div className="max-w-6xl mx-auto">
          <Skeleton className="h-6 w-32 mb-6" />
          {/* Metric Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            {[...Array(4)].map((_, i) => (
              <MetricCardSkeleton key={i} />
            ))}
          </div>
          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="border border-[#E5E7EB] rounded-lg p-6">
              <Skeleton className="h-4 w-32 mb-4" />
              <div className="space-y-3">
                {[...Array(5)].map((_, i) => (
                  <div key={i}>
                    <div className="flex justify-between mb-1">
                      <Skeleton className="h-3 w-20" />
                      <Skeleton className="h-3 w-8" />
                    </div>
                    <Skeleton className="h-2 w-full rounded-full" />
                  </div>
                ))}
              </div>
            </div>
            <div className="border border-[#E5E7EB] rounded-lg p-6">
              <Skeleton className="h-4 w-40 mb-4" />
              {[...Array(3)].map((_, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-lg bg-[#F9FAFB] mb-2">
                  <Skeleton className="w-8 h-8 rounded-full" />
                  <div className="flex-1">
                    <Skeleton className="h-4 w-32 mb-1" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

// Pipeline board skeleton (Kanban style)
export function PipelineBoardSkeleton() {
  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {[...Array(6)].map((_, columnIndex) => (
        <div
          key={columnIndex}
          className="w-72 flex-shrink-0 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB]"
        >
          {/* Column Header */}
          <div className="flex items-center justify-between p-3 border-b border-[#E5E7EB]">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-5 w-5 rounded-full" />
          </div>
          {/* Cards */}
          <div className="p-2 space-y-2">
            {[...Array(3)].map((_, cardIndex) => (
              <div
                key={cardIndex}
                className="rounded-lg bg-white p-3 shadow-sm border border-[#E5E7EB]"
              >
                <div className="flex items-center gap-2 mb-2">
                  <Skeleton className="w-8 h-8 rounded-full" />
                  <div className="flex-1">
                    <Skeleton className="h-4 w-28 mb-1" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
                <div className="flex gap-1 mt-2">
                  <Skeleton className="h-5 w-14 rounded" />
                  <Skeleton className="h-5 w-12 rounded" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// Dashboard stats cards skeleton
export function DashboardStatsCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {[...Array(4)].map((_, i) => (
        <div
          key={i}
          className="border border-[#E5E7EB] rounded-lg p-4 bg-white"
        >
          <div className="flex items-center justify-between mb-2">
            <Skeleton className="w-10 h-10 rounded-lg" />
            <Skeleton className="w-12 h-5 rounded-full" />
          </div>
          <Skeleton className="h-8 w-16 mb-1" />
          <Skeleton className="h-4 w-24" />
        </div>
      ))}
    </div>
  );
}

// Pagination skeleton
export function PaginationSkeleton() {
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-[#E5E7EB]">
      <Skeleton className="h-4 w-32" />
      <div className="flex gap-1">
        <Skeleton className="w-8 h-8 rounded" />
        <Skeleton className="w-8 h-8 rounded" />
        <Skeleton className="w-8 h-8 rounded" />
        <Skeleton className="w-8 h-8 rounded" />
        <Skeleton className="w-8 h-8 rounded" />
      </div>
    </div>
  );
}

// Search and filter bar skeleton
export function SearchFilterSkeleton() {
  return (
    <div className="flex items-center gap-3 mb-4">
      <Skeleton className="h-10 w-64 rounded-lg" />
      <Skeleton className="h-10 w-32 rounded-lg" />
      <Skeleton className="h-10 w-32 rounded-lg" />
      <div className="flex-1" />
      <Skeleton className="h-10 w-28 rounded-lg" />
    </div>
  );
}

// Loading wrapper component
interface LoadingWrapperProps {
  isLoading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
}

export function LoadingWrapper({ isLoading, skeleton, children }: LoadingWrapperProps) {
  if (isLoading) {
    return <>{skeleton}</>;
  }
  return <>{children}</>;
}
