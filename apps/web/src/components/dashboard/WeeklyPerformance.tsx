"use client";

import { clsx } from "clsx";
import { Skeleton } from "@/components/ui/Skeleton";
import { TrendingUp, TrendingDown, Minus, Users, Calendar, FileCheck } from "lucide-react";

interface PerformanceMetric {
  id: string;
  label: string;
  value: number;
  change: number | null; // Percentage change from last week; null when last week was zero
  icon: typeof Users;
  color: string;
}

interface WeeklyPerformanceProps {
  metrics: PerformanceMetric[];
  isLoading?: boolean;
}

function getTrendIcon(change: number | null) {
  if (change === null) return TrendingUp;
  if (change > 0) return TrendingUp;
  if (change < 0) return TrendingDown;
  return Minus;
}

function getTrendColor(change: number | null) {
  if (change === null) return "text-emerald-700";
  if (change > 0) return "text-emerald-700";
  if (change < 0) return "text-red-600";
  return "text-gray-500";
}

function formatChange(change: number | null) {
  if (change === null) return "New";
  if (change === 0) return "No change";
  const sign = change > 0 ? "+" : "";
  return `${sign}${change}%`;
}

export function WeeklyPerformance({ metrics, isLoading = false }: WeeklyPerformanceProps) {
  if (isLoading) {
    return <WeeklyPerformanceSkeleton />;
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 w-full h-full flex flex-col min-h-0">
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <h3 className="text-sm font-semibold text-gray-800">This Week</h3>
        <span className="text-xs text-gray-500">vs last week</span>
      </div>

      <div className="space-y-4 flex-1 min-h-0 overflow-y-auto">
        {metrics.map((metric) => {
          const TrendIcon = getTrendIcon(metric.change);
          const trendColor = getTrendColor(metric.change);

          return (
            <div key={metric.id} className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={clsx("w-9 h-9 rounded-lg flex items-center justify-center", metric.color)}>
                  <metric.icon className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">{metric.label}</p>
                  <p className="text-lg font-semibold text-gray-800">{metric.value}</p>
                </div>
              </div>
              <div className={clsx("flex items-center gap-1", trendColor)}>
                <TrendIcon className="w-4 h-4" />
                <span className="text-sm font-medium">{formatChange(metric.change)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function WeeklyPerformanceSkeleton() {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-3 w-16" />
      </div>
      <div className="space-y-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Skeleton className="w-9 h-9 rounded-lg" />
              <div>
                <Skeleton className="h-3 w-20 mb-1" />
                <Skeleton className="h-5 w-10" />
              </div>
            </div>
            <Skeleton className="h-4 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}
