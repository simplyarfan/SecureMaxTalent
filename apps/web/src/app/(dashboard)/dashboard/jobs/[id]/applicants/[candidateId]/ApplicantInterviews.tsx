"use client";

import { useState } from "react";
import { useSWRConfig } from "swr";
import { clsx } from "clsx";
import { CalendarPlus, Check, ExternalLink, Loader2, MapPin, Video } from "lucide-react";
import { ScorecardDialog } from "@/components/interviews/ScorecardDialog";
import { useToast } from "@/contexts/ToastContext";
import { useUser } from "@/contexts/UserContext";
import type { Interview } from "./types";

const TYPE_LABEL: Record<string, string> = {
  PHONE_SCREEN: "Phone call",
  VIDEO: "Video call",
  ONSITE: "In person",
  TECHNICAL: "Technical interview",
  CULTURE_FIT: "Culture fit",
  FINAL: "Final interview",
};

const STATUS_CHIP: Record<string, { label: string; className: string }> = {
  SCHEDULED: { label: "Booked", className: "bg-surface text-ink" },
  COMPLETED: { label: "Done", className: "bg-emerald-50 text-emerald-700" },
  CANCELLED: { label: "Cancelled", className: "bg-surface text-ink-soft line-through" },
  NO_SHOW: { label: "No-show", className: "bg-amber-50 text-amber-800" },
};

interface ApplicantInterviewsProps {
  interviews: Interview[];
  candidateName: string;
  /** False once the application is closed */
  canSchedule: boolean;
  onSchedule: () => void;
  onReschedule: (interview: Interview) => void;
  onChanged: () => void | Promise<unknown>;
}

export function ApplicantInterviews({ interviews, candidateName, canSchedule, onSchedule, onReschedule, onChanged }: ApplicantInterviewsProps) {
  const toast = useToast();
  const { user, isAdmin, isHiringManager } = useUser();
  const { mutate: revalidate } = useSWRConfig();
  const [busyId, setBusyId] = useState<string | null>(null);
  // Marking an interview done goes straight on to its scorecard
  const [scoring, setScoring] = useState<Interview | null>(null);
  const [cancelling, setCancelling] = useState<Interview | null>(null);
  const [notify, setNotify] = useState(true);
  const firstName = candidateName.split(" ")[0] || candidateName;

  const sorted = [...interviews].sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());

  const markDone = async (iv: Interview) => {
    setBusyId(iv.id);
    try {
      const res = await fetch(`/api/interviews/${iv.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "COMPLETED" }),
      });
      if (!res.ok) throw new Error();
      await onChanged();
      const canScore = iv.interviewer?.id === user?.id || isAdmin || isHiringManager;
      if (canScore) {
        toast.success("Marked as done. Add your scorecard while it's fresh.");
        setScoring(iv);
      } else {
        toast.success(`Marked as done. ${iv.interviewer?.fullName ?? "The interviewer"} can now add their scorecard.`);
      }
    } catch {
      toast.error("Couldn't update the interview");
    } finally {
      setBusyId(null);
    }
  };

  const confirmCancel = async () => {
    if (!cancelling) return;
    setBusyId(cancelling.id);
    try {
      const res = await fetch(`/api/interviews/${cancelling.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sendEmail: notify }),
      });
      if (!res.ok) throw new Error();
      toast.success(notify ? `Interview cancelled and ${firstName} was told` : "Interview cancelled");
      setCancelling(null);
      await onChanged();
    } catch {
      toast.error("Couldn't cancel the interview");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-white">
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-ink">Interviews</h2>
        {canSchedule && (
          <button type="button" onClick={onSchedule} className="btn btn-dark btn-sm">
            <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" /> Schedule interview
          </button>
        )}
      </header>

      {sorted.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <Video className="mx-auto h-6 w-6 text-ink-soft" aria-hidden="true" />
          <p className="mt-2 text-[14.5px] text-ink">No interviews yet</p>
          <p className="text-[13.5px] text-ink-muted">Booking one sends {firstName} an invite and adds it to your calendar.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {sorted.map((iv) => {
            const when = new Date(iv.scheduledAt);
            const chip = STATUS_CHIP[iv.status] ?? STATUS_CHIP.SCHEDULED;
            const upcoming = iv.status === "SCHEDULED";
            const busy = busyId === iv.id;
            return (
              <li key={iv.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-surface">
                  <span className="text-[10.5px] font-medium uppercase text-ink-muted">
                    {when.toLocaleDateString("en-GB", { month: "short" })}
                  </span>
                  <span className="text-[17px] font-semibold leading-none text-ink">{when.getDate()}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-2">
                    <span className="text-[14.5px] font-medium text-ink">{TYPE_LABEL[iv.type] ?? iv.type}</span>
                    <span className={clsx("rounded-full px-2 py-0.5 text-[11.5px] font-medium", chip.className)}>{chip.label}</span>
                  </span>
                  <span className="text-[13px] text-ink-muted">
                    {when.toLocaleDateString("en-GB", { weekday: "short" })},{" "}
                    {when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} · {iv.durationMinutes} min
                    {iv.interviewer && ` · with ${iv.interviewer.fullName}`}
                  </span>
                  {iv.location && (
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[13px] text-ink-muted">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {iv.location}
                    </span>
                  )}
                </span>
                {upcoming && canSchedule && (
                  <span className="flex flex-wrap items-center gap-1.5">
                    {iv.meetingUrl && (
                      <a
                        href={iv.meetingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-dark btn-sm"
                      >
                        Join <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => markDone(iv)}
                      className="btn btn-secondary btn-sm"
                    >
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" aria-hidden="true" />} Mark done
                    </button>
                    <button
                      type="button"
                      onClick={() => onReschedule(iv)}
                      className="btn btn-ghost btn-sm"
                    >
                      Reschedule
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotify(true);
                        setCancelling(iv);
                      }}
                      className="btn btn-danger btn-sm"
                    >
                      Cancel
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {scoring && (
        <ScorecardDialog
          interviewId={scoring.id}
          candidateName={candidateName}
          interviewLabel={`${TYPE_LABEL[scoring.type] ?? scoring.type}, ${new Date(scoring.scheduledAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
          onClose={() => setScoring(null)}
          onSubmitted={async () => {
            await revalidate((key) => typeof key === "string" && key.endsWith("/feedback"));
            await onChanged();
          }}
        />
      )}

      {cancelling && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="cancel-iv-title">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={() => !busyId && setCancelling(null)} />
          <div className="relative w-full max-w-[420px] rounded-2xl bg-white p-6 shadow-modal">
            <h2 id="cancel-iv-title" className="text-[18px] font-semibold text-ink">
              Cancel this interview?
            </h2>
            <p className="mt-1.5 text-[14px] text-ink-muted">
              {new Date(cancelling.scheduledAt).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}. It
              comes off your calendar too.
            </p>
            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5">
              <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="mt-0.5 h-4 w-4 accent-ink" />
              <span className="text-[14px] text-ink">Email {firstName} to say it&apos;s cancelled</span>
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setCancelling(null)} disabled={!!busyId} className="btn btn-secondary">
                Keep it
              </button>
              <button
                type="button"
                onClick={confirmCancel}
                disabled={!!busyId}
                className="btn btn-primary"
              >
                {busyId && <Loader2 className="h-4 w-4 animate-spin" />} Cancel interview
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
