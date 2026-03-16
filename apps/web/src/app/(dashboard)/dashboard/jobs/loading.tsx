import {
  SearchFilterSkeleton,
  JobRowSkeleton,
  PaginationSkeleton,
} from "@/components/ui/Skeleton";

export default function JobsLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="h-7 w-32 bg-gray-200 rounded animate-pulse" />
        <div className="h-9 w-28 bg-gray-200 rounded-lg animate-pulse" />
      </div>

      <SearchFilterSkeleton />

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-100">
              <th className="px-4 py-3 text-left">
                <div className="h-3 w-16 bg-gray-200 rounded animate-pulse" />
              </th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 8 }).map((_, i) => (
              <JobRowSkeleton key={i} />
            ))}
          </tbody>
        </table>
      </div>

      <PaginationSkeleton />
    </div>
  );
}
