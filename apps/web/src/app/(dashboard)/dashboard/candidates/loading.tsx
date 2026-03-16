import {
  SearchFilterSkeleton,
  CandidateRowSkeleton,
  PaginationSkeleton,
} from "@/components/ui/Skeleton";

export default function CandidatesLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="h-7 w-40 bg-gray-200 rounded animate-pulse" />
        <div className="h-9 w-32 bg-gray-200 rounded-lg animate-pulse" />
      </div>

      <SearchFilterSkeleton />

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full">
          <tbody>
            {Array.from({ length: 10 }).map((_, i) => (
              <CandidateRowSkeleton key={i} />
            ))}
          </tbody>
        </table>
      </div>

      <PaginationSkeleton />
    </div>
  );
}
