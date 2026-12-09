import { clsx } from "clsx";

export interface PipelineCounts {
  new: number;
  screening: number;
  interview: number;
  offer: number;
  hired?: number;
}

// Neutral greys that darken as candidates move on, red for offers
export const PIPELINE_SEGMENTS = [
  { key: "new", label: "New", className: "bg-[#c6c6cd]" },
  { key: "screening", label: "Screening", className: "bg-[#9a9aa3]" },
  { key: "interview", label: "Interview", className: "bg-[#3a3a42]" },
  { key: "offer", label: "Offer", className: "bg-primary" },
] as const;

interface PipelineBarProps {
  counts: PipelineCounts;
  className?: string;
}

/** One stacked bar showing how a job's active candidates spread across stages. */
export function PipelineBar({ counts, className }: PipelineBarProps) {
  const total = PIPELINE_SEGMENTS.reduce((sum, s) => sum + (counts[s.key] || 0), 0);
  const summary = PIPELINE_SEGMENTS.map((s) => `${counts[s.key] || 0} ${s.label.toLowerCase()}`).join(", ");

  return (
    <div
      role="img"
      aria-label={total ? summary : "No active candidates"}
      title={total ? summary : "No active candidates"}
      className={clsx("flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-[#efeff1]", className)}
    >
      {total > 0 &&
        PIPELINE_SEGMENTS.map((s) =>
          counts[s.key] ? (
            <span key={s.key} className={s.className} style={{ width: `${(counts[s.key] / total) * 100}%` }} />
          ) : null
        )}
    </div>
  );
}

/** Small colour key for the bars. */
export function PipelineLegend({ className }: { className?: string }) {
  return (
    <div className={clsx("flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-ink-muted", className)}>
      {PIPELINE_SEGMENTS.map((s) => (
        <span key={s.key} className="flex items-center gap-1.5">
          <span className={clsx("h-2.5 w-2.5 rounded-[3px]", s.className)} />
          {s.label}
        </span>
      ))}
    </div>
  );
}
