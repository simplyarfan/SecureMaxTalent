"use client";

import { useState } from "react";
import useSWR from "swr";
import { clsx } from "clsx";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";

interface Match {
  overallScore: number;
  overallLabel: string;
  skillsScore: number;
  experienceScore: number;
  educationScore: number;
  narrative: string;
  scoringBreakdown: { strengths?: string[]; gaps?: string[] } | null;
  updatedAt: string;
}

interface MatchResponse {
  success: boolean;
  data?: { match: Match | null; configured: boolean };
  error?: string;
}

interface AiMatchCardProps {
  applicationId: string;
  /** Refresh the page data so the board score updates too */
  onChanged?: () => void;
}

const STRONG_SCORE = 75;
const GOOD_SCORE = 50;

function scoreTone(score: number): string {
  if (score >= STRONG_SCORE) return "bg-emerald-50 text-emerald-700";
  if (score >= GOOD_SCORE) return "bg-amber-50 text-amber-800";
  return "bg-surface text-ink-muted";
}

function SubScore({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex justify-between text-xs text-ink-muted">
        <span>{label}</span>
        <span className="tabular-nums">{Math.round(value)}</span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-surface">
        <div className="h-1.5 rounded-full bg-ink" style={{ width: `${Math.round(value)}%` }} />
      </div>
    </div>
  );
}

export function AiMatchCard({ applicationId, onChanged }: AiMatchCardProps) {
  const toast = useToast();
  const url = `/api/applications/${applicationId}/ai-match`;
  const { data, mutate } = useSWR<MatchResponse>(url);
  const [running, setRunning] = useState(false);

  const match = data?.data?.match ?? null;
  const configured = data?.data?.configured ?? true;

  const run = async () => {
    setRunning(true);
    try {
      const res = await fetch(url, { method: "POST" });
      const body = (await res.json()) as MatchResponse;
      if (!res.ok || !body.success) throw new Error(body.error || "The AI check didn't work");
      await mutate(body, { revalidate: false });
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The AI check didn't work");
    } finally {
      setRunning(false);
    }
  };

  const strengths = match?.scoringBreakdown?.strengths ?? [];
  const gaps = match?.scoringBreakdown?.gaps ?? [];

  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-label="AI match">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-ink-muted" aria-hidden />
          <h3 className="text-[14px] font-semibold text-ink">How well they fit</h3>
        </div>
        {configured && (
          <button
            onClick={run}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface disabled:opacity-50"
          >
            {running ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : match ? (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
            )}
            {running ? "Reading CV…" : match ? "Check again" : "Check match"}
          </button>
        )}
      </div>

      {!configured && !match && (
        <p className="mt-2 text-sm text-ink-muted">AI matching isn&apos;t set up yet. An admin can turn it on in Settings.</p>
      )}

      {configured && !match && !running && (
        <p className="mt-2 text-sm text-ink-muted">Reads the CV against this job and gives a short summary.</p>
      )}

      {match && (
        <div className="mt-3 space-y-3">
          <div className="flex items-baseline gap-2">
            <span className="text-[32px] font-semibold leading-none tracking-tight text-ink">{match.overallScore}%</span>
            <span className={clsx("rounded-full px-2 py-0.5 text-[12px] font-medium", scoreTone(match.overallScore))}>
              {match.overallLabel} fit
            </span>
          </div>
          {match.narrative && <p className="text-sm leading-relaxed text-ink">{match.narrative}</p>}
          <div className="grid grid-cols-3 gap-3">
            <SubScore label="Skills" value={match.skillsScore} />
            <SubScore label="Experience" value={match.experienceScore} />
            <SubScore label="Education" value={match.educationScore} />
          </div>
          {(strengths.length > 0 || gaps.length > 0) && (
            <div className="grid gap-3">
              {strengths.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-ink-muted">Strengths</p>
                  <ul className="mt-1 space-y-1 text-sm text-ink">
                    {strengths.map((s) => (
                      <li key={s}>+ {s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {gaps.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-ink-muted">Gaps</p>
                  <ul className="mt-1 space-y-1 text-sm text-ink">
                    {gaps.map((g) => (
                      <li key={g}>– {g}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          <p className="text-xs text-ink-soft">
            A guide, not a decision. Checked {new Date(match.updatedAt).toLocaleDateString("en-GB")}.
          </p>
        </div>
      )}
    </section>
  );
}
