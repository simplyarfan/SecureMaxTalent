import { TaskSkeleton } from "@/components/ui/Skeleton";

export default function TasksLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="h-7 w-24 bg-gray-200 rounded animate-pulse" />
        <div className="h-9 w-28 bg-gray-200 rounded-lg animate-pulse" />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="space-y-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <TaskSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
