"use client";

import { clsx } from "clsx";
import { Skeleton } from "@/components/ui/Skeleton";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

interface PipelineStage {
  name: string;
  count: number;
  color: string;
  bgColor: string;
}

interface HiringPipelineProps {
  stages: PipelineStage[];
  isLoading?: boolean;
}

const defaultStages: PipelineStage[] = [
  { name: "Applied", count: 0, color: "text-slate-600", bgColor: "bg-slate-100" },
  { name: "Screening", count: 0, color: "text-blue-600", bgColor: "bg-blue-100" },
  { name: "Interview", count: 0, color: "text-purple-600", bgColor: "bg-purple-100" },
  { name: "Offer", count: 0, color: "text-amber-600", bgColor: "bg-amber-100" },
  { name: "Hired", count: 0, color: "text-emerald-600", bgColor: "bg-emerald-100" },
];

export function HiringPipeline({ stages = defaultStages, isLoading = false }: HiringPipelineProps) {
  if (isLoading) {
    return <HiringPipelineSkeleton />;
  }

  const totalCandidates = stages.reduce((sum, stage) => sum + stage.count, 0);
  const maxCount = Math.max(...stages.map(s => s.count), 1);

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 w-full h-full flex flex-col min-h-0">
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <h3 className="text-sm font-semibold text-[#1F2937]">Hiring Pipeline</h3>
        <span className="text-xs text-[#6B7280]">
          {totalCandidates} active candidate{totalCandidates !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Funnel Visualization */}
      <div className="space-y-2 flex-1 min-h-0">
        {stages.map((stage, index) => {
          const widthPercent = Math.max((stage.count / maxCount) * 100, 15);

          return (
            <div key={stage.name} className="flex items-center gap-3">
              <div className="w-20 text-xs text-[#6B7280] text-right flex-shrink-0">
                {stage.name}
              </div>
              <div className="flex-1 h-8 bg-[#F3F4F6] rounded-md overflow-hidden relative">
                <div
                  className={clsx(
                    "h-full rounded-md flex items-center justify-end pr-3 transition-all duration-500",
                    stage.bgColor
                  )}
                  style={{ width: `${widthPercent}%` }}
                >
                  <span className={clsx("text-sm font-semibold", stage.color)}>
                    {stage.count}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend / Conversion hint */}
      <div className="mt-4 pt-4 border-t border-[#E5E7EB] flex-shrink-0">
        <div className="flex items-center justify-between text-xs text-[#6B7280]">
          <span>View full pipeline</span>
          <a href="/dashboard/jobs" className="text-primary hover:text-primary-hover font-medium">
            Manage Jobs →
          </a>
        </div>
      </div>
    </div>
  );
}

export function HiringPipelineSkeleton() {
  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3 w-24" />
      </div>
      <div className="space-y-2">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="w-20 h-3" />
            <Skeleton className="flex-1 h-8 rounded-md" />
          </div>
        ))}
      </div>
      <div className="mt-4 pt-4 border-t border-[#E5E7EB]">
        <div className="flex items-center justify-between">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-20" />
        </div>
      </div>
    </div>
  );
}
