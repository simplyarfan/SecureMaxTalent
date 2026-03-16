import { JobRowSkeleton } from "@/components/ui/Skeleton";

export default function ApprovalsLoading() {
  return (
    <div className="space-y-6">
      <div className="h-7 w-36 bg-gray-200 rounded animate-pulse" />

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full">
          <tbody>
            {Array.from({ length: 5 }).map((_, i) => (
              <JobRowSkeleton key={i} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
