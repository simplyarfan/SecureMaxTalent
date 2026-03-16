import { Skeleton } from "@/components/ui/Skeleton";

export default function SettingsLoading() {
  return (
    <div className="space-y-6">
      <div className="h-7 w-28 bg-gray-200 rounded animate-pulse" />

      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-6">
        {/* Profile section */}
        <div className="flex items-center gap-4 pb-6 border-b border-gray-100">
          <Skeleton className="w-16 h-16 rounded-full" />
          <div>
            <Skeleton className="h-5 w-40 mb-2" />
            <Skeleton className="h-4 w-56" />
          </div>
        </div>

        {/* Form fields */}
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i}>
            <Skeleton className="h-4 w-24 mb-2" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
        ))}

        <Skeleton className="h-10 w-32 rounded-lg" />
      </div>
    </div>
  );
}
