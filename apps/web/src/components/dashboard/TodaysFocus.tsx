"use client";

import { clsx } from "clsx";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  AlertTriangle,
  Calendar,
  FileText,
  CheckCircle2,
  Clock,
  ChevronRight,
  UserCheck,
  Briefcase,
  Bell,
} from "lucide-react";
import Link from "next/link";

interface FocusItem {
  id: string;
  type: "overdue" | "interview" | "review" | "approval" | "action" | "followup" | "pipeline";
  count: number;
  label: string;
  href?: string;
  priority?: "high" | "medium" | "low";
  description?: string;
}

interface TodaysFocusProps {
  items: FocusItem[];
  isLoading?: boolean;
}

const iconMap = {
  overdue: AlertTriangle,
  interview: Calendar,
  review: FileText,
  approval: CheckCircle2,
  action: Bell,
  followup: UserCheck,
  pipeline: Briefcase,
};

const colorMap = {
  overdue: {
    bg: "bg-red-50",
    text: "text-red-600",
    icon: "text-red-500",
    border: "border-red-100",
  },
  interview: {
    bg: "bg-purple-50",
    text: "text-purple-600",
    icon: "text-purple-500",
    border: "border-purple-100",
  },
  review: {
    bg: "bg-blue-50",
    text: "text-blue-600",
    icon: "text-blue-500",
    border: "border-blue-100",
  },
  approval: {
    bg: "bg-amber-50",
    text: "text-amber-600",
    icon: "text-amber-500",
    border: "border-amber-100",
  },
  action: {
    bg: "bg-green-50",
    text: "text-green-600",
    icon: "text-green-500",
    border: "border-green-100",
  },
  followup: {
    bg: "bg-orange-50",
    text: "text-orange-600",
    icon: "text-orange-500",
    border: "border-orange-100",
  },
  pipeline: {
    bg: "bg-slate-50",
    text: "text-slate-600",
    icon: "text-slate-500",
    border: "border-slate-200",
  },
};

export function TodaysFocus({ items, isLoading = false }: TodaysFocusProps) {
  if (isLoading) {
    return <TodaysFocusSkeleton />;
  }

  // Filter out items with 0 count
  const activeItems = items.filter((item) => item.count > 0);

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-[#1F2937]">Today&apos;s Focus</h3>
        <Clock className="w-4 h-4 text-[#9CA3AF]" />
      </div>

      {activeItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-6 text-center">
          <div className="w-10 h-10 bg-emerald-50 rounded-full flex items-center justify-center mb-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-sm font-medium text-[#1F2937]">All caught up!</p>
          <p className="text-xs text-[#6B7280] mt-1">No urgent items to address</p>
        </div>
      ) : (
        <div className="space-y-2">
          {activeItems.map((item) => {
            const Icon = iconMap[item.type];
            const colors = colorMap[item.type];
            const Wrapper = item.href ? Link : "div";

            return (
              <Wrapper
                key={item.id}
                href={item.href || "#"}
                className={clsx(
                  "flex items-center justify-between p-3 rounded-lg border transition-colors",
                  colors.bg,
                  colors.border,
                  item.href && "hover:opacity-80 cursor-pointer"
                )}
              >
                <div className="flex items-center gap-3">
                  <Icon className={clsx("w-4 h-4", colors.icon)} />
                  <span className={clsx("text-sm font-medium", colors.text)}>
                    {item.count} {item.label}
                  </span>
                </div>
                {item.href && (
                  <ChevronRight className={clsx("w-4 h-4", colors.icon)} />
                )}
              </Wrapper>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function TodaysFocusSkeleton() {
  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-4 rounded" />
      </div>
      <div className="space-y-2">
        {[...Array(3)].map((_, i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
