"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { Loader2 } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import {
  DEFAULT_CRITERIA,
  RECOMMENDATIONS,
  RECOMMENDATION_LABELS,
  SCORE_LABELS,
  SCORE_MAX,
  SCORE_MIN,
  type Recommendation,
} from "@/lib/scorecard";
import { useDialog } from "@/hooks/useDialog";

interface ScorecardDialogProps {
  interviewId: string;
  candidateName: string;
  /** e.g. "Technical interview, 9 Dec" */
  interviewLabel: string;
  onClose: () => void;
  onSubmitted: () => void | Promise<void>;
}

const SCORES = Array.from({ length: SCORE_MAX - SCORE_MIN + 1 }, (_, i) => SCORE_MIN + i);

/** One scorecard per interview. Others' feedback stays hidden until this is sent. */
export function ScorecardDialog({ interviewId, candidateName, interviewLabel, onClose, onSubmitted }: ScorecardDialogProps) {
  const dialogRef = useDialog(onClose);
  const toast = useToast();
  const [scores, setScores] = useState<Record<string, number>>({});
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const allRated = DEFAULT_CRITERIA.every((c) => scores[c]);
  const canSubmit = allRated && recommendation !== null && !saving;

  const submit = async () => {
    if (!canSubmit || !recommendation) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/interviews/${interviewId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recommendation,
          criteria: DEFAULT_CRITERIA.map((name) => ({ name, score: scores[name] })),
          notes,
        }),
      });
      const json: { success: boolean; error?: string } = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Couldn't save your feedback");
      toast.success("Feedback submitted");
      await onSubmitted();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save your feedback");
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="scorecard-title">
      <button
        type="button"
        aria-label="Cancel"
        className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
        onClick={() => !saving && onClose()}
      />
      <div className="relative flex max-h-[92vh] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl bg-white shadow-modal">
        <div className="overflow-y-auto p-6">
          <h2 id="scorecard-title" className="text-[18px] font-semibold text-ink">
            Feedback on {candidateName}
          </h2>
          <p className="mt-1 text-[14px] text-ink-muted">
            {interviewLabel}. Your team&apos;s scores stay hidden until you submit yours.
          </p>

          <fieldset className="mt-6">
            <legend className="text-[14px] font-medium text-ink">Rate each area</legend>
            <div className="mt-3 divide-y divide-line rounded-xl border border-line">
              {DEFAULT_CRITERIA.map((name) => (
                <div key={name} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <span className="text-[14px] text-ink">{name}</span>
                  <div className="segmented" role="radiogroup" aria-label={name}>
                    {SCORES.map((score) => (
                      <button
                        key={score}
                        type="button"
                        role="radio"
                        aria-checked={scores[name] === score}
                        onClick={() => setScores((s) => ({ ...s, [name]: score }))}
                        className="segmented-item"
                      >
                        {SCORE_LABELS[score]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-6">
            <legend className="text-[14px] font-medium text-ink">Should we hire?</legend>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup">
              {RECOMMENDATIONS.map((rec) => (
                <button
                  key={rec}
                  type="button"
                  role="radio"
                  aria-checked={recommendation === rec}
                  onClick={() => setRecommendation(rec)}
                  className={clsx(
                    "h-11 rounded-xl border text-[14px] font-medium transition-colors",
                    recommendation === rec
                      ? rec.endsWith("YES")
                        ? "border-ink bg-ink text-white"
                        : "border-primary bg-primary/[0.06] text-primary-700"
                      : "border-line bg-white text-ink-muted hover:border-ink/30 hover:text-ink"
                  )}
                >
                  {RECOMMENDATION_LABELS[rec]}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="mt-6 flex flex-col gap-1.5">
            <label htmlFor="scorecard-notes" className="text-[14px] font-medium text-ink">
              Notes <span className="font-normal text-ink-soft">(optional)</span>
            </label>
            <textarea
              id="scorecard-notes"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What stood out, and anything the next interviewer should dig into"
              className="w-full resize-none rounded-[10px] border border-[#c6c6cd] px-3.5 py-2.5 text-[14px] text-ink placeholder:text-ink-soft focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10"
            />
          </div>

          {error && (
            <p role="alert" className="mt-3 text-[13px] text-red-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-6 py-4">
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary">
            Cancel
          </button>
          <button type="button" onClick={submit} disabled={!canSubmit} className="btn btn-primary">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? "Submitting…" : "Submit feedback"}
          </button>
        </div>
      </div>
    </div>
  );
}
