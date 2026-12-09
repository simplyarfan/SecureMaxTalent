import { NotificationSkeleton } from "@/components/ui/Skeleton";

export default function NotificationsLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="h-7 w-40 bg-line rounded animate-pulse" />
        <div className="h-9 w-28 bg-line rounded-lg animate-pulse" />
      </div>

      <div className="bg-white rounded-xl border border-line divide-y divide-line">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="p-4">
            <NotificationSkeleton />
          </div>
        ))}
      </div>
    </div>
  );
}
