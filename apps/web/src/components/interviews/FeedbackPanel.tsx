"use client";

import { useState } from "react";
import useSWR from "swr";
import { clsx } from "clsx";
import { Lock } from "lucide-react";
import { ScorecardDialog } from "./ScorecardDialog";
import { RECOMMENDATION_LABELS, SCORE_LABELS, type Scorecard } from "@/lib/scorecard";

interface FeedbackItem {
  interviewId: string;
  type: string;
  status: string;
  scheduledAt: string;
  interviewer: { id: string; fullName: string; avatarUrl: string | null } | null;
  isMine: boolean;
  canSubmit: boolean;
  scorecard: Scorecard | null;
  hidden: boolean;
}

interface FeedbackResponse {
  success: boolean;
  data: FeedbackItem[];
  blind: boolean;
}

const TYPE_LABELS: Record<string, string> = {
  PHONE_SCREEN: "Phone screen",
  VIDEO: "Video interview",
  ONSITE: "On-site interview",
  TECHNICAL: "Technical interview",
  CULTURE_FIT: "Culture fit",
  FINAL: "Final round",
};

function interviewLabel(item: FeedbackItem) {
  const date = new Date(item.scheduledAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${TYPE_LABELS[item.type] ?? item.type}, ${date}`;
}

function initials(name?: string) {
  return (name ?? "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}

/** Scorecards for one application: tally on top, one row per interview. */
export function FeedbackPanel({ applicationId, candidateName }: { applicationId: string; candidateName: string }) {
  const { data, mutate } = useSWR<FeedbackResponse>(`/api/applications/${applicationId}/feedback`);
  const [open, setOpen] = useState<FeedbackItem | null>(null);
  const items = data?.success ? data.data : [];
  if (items.length === 0) return null;

  const submitted = items.filter((i) => i.scorecard);
  const tally = submitted.reduce<Record<string, number>>((acc, i) => {
    const rec = i.scorecard?.recommendation;
    if (rec) acc[rec] = (acc[rec] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <section className="rounded-2xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h3 className="text-[15px] font-semibold text-ink">Interview feedback</h3>
          <p className="text-[13px] text-ink-muted">
            {submitted.length} of {items.length} scorecards in
            {data?.blind ? " · submit yours to see the rest" : ""}
          </p>
        </div>
        {!data?.blind && submitted.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {(["STRONG_YES", "YES", "NO", "STRONG_NO"] as const)
              .filter((r) => tally[r])
              .map((r) => (
                <span
                  key={r}
                  className={clsx(
                    "rounded-full px-2.5 py-1 text-[12.5px] font-medium",
                    r.endsWith("YES") ? "bg-ink text-white" : "bg-primary/[0.08] text-primary-700"
                  )}
                >
                  {tally[r]} {RECOMMENDATION_LABELS[r].toLowerCase()}
                </span>
              ))}
          </div>
        )}
      </div>

      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.interviewId} className="px-5 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-white">
                {initials(item.interviewer?.fullName)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-ink">
                  {item.interviewer?.fullName ?? "Interviewer"}
                  {item.isMine && <span className="font-normal text-ink-muted"> (you)</span>}
                </p>
                <p className="text-[13px] text-ink-muted">{interviewLabel(item)}</p>
              </div>
              {item.scorecard ? (
                <span
                  className={clsx(
                    "rounded-full px-2.5 py-1 text-[12.5px] font-medium",
                    item.scorecard.recommendation.endsWith("YES") ? "bg-ink text-white" : "bg-primary/[0.08] text-primary-700"
                  )}
                >
                  {RECOMMENDATION_LABELS[item.scorecard.recommendation]}
                </span>
              ) : item.hidden ? (
                <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-muted">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Hidden until you submit
                </span>
              ) : item.canSubmit ? (
                <button type="button" onClick={() => setOpen(item)} className="btn btn-primary btn-sm">
                  Give feedback
                </button>
              ) : (
                <span className="text-[13px] text-ink-soft">
                  {new Date(item.scheduledAt).getTime() > Date.now() ? "Not yet held" : "Waiting for feedback"}
                </span>
              )}
            </div>

            {item.scorecard && (
              <div className="mt-3 pl-11">
                <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-4">
                  {item.scorecard.criteria.map((c) => (
                    <div key={c.name}>
                      <dt className="text-[12px] text-ink-muted">{c.name}</dt>
                      <dd className="text-[13.5px] font-medium text-ink">{SCORE_LABELS[c.score] ?? c.score}</dd>
                    </div>
                  ))}
                </dl>
                {item.scorecard.notes && (
                  <p className="mt-2 whitespace-pre-line text-[13.5px] text-ink-muted">{item.scorecard.notes}</p>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {open && (
        <ScorecardDialog
          interviewId={open.interviewId}
          candidateName={candidateName}
          interviewLabel={interviewLabel(open)}
          onClose={() => setOpen(null)}
          onSubmitted={async () => { await mutate(); }}
        />
      )}
    </section>
  );
}
