"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { Loader2, Plus, Video, X } from "lucide-react";

import { useToast } from "@/contexts/ToastContext";
import { useUser } from "@/contexts/UserContext";
import { MAX_PROPOSAL_SLOTS, MIN_PROPOSAL_SLOTS, PROPOSAL_DURATIONS } from "@/lib/interview-proposals";
import { useDialog } from "@/hooks/useDialog";
import { Select } from "@/components/ui/Select";
import { TeamsLogo } from "@/components/ui/TeamsLogo";

interface OfferTimesDialogProps {
  applicationId: string;
  candidateName: string;
  onClose: () => void;
  onOffered: () => void | Promise<unknown>;
}

type InterviewKind = "VIDEO" | "PHONE_SCREEN" | "ONSITE";

const KINDS: { value: InterviewKind; label: string }[] = [
  { value: "VIDEO", label: "Video" },
  { value: "PHONE_SCREEN", label: "Phone" },
  { value: "ONSITE", label: "In person" },
];

const STARTING_ROWS = 3;
const DEFAULT_HOURS = [10, 13, 15];

interface SlotRow {
  key: number;
  date: string;
  time: string;
}

function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Next weekday (Sunday to Thursday, the Saudi work week) after today. */
function nextWorkday(): Date {
  const d = new Date();
  do {
    d.setDate(d.getDate() + 1);
  } while (d.getDay() === 5 || d.getDay() === 6);
  return d;
}

const fieldClass =
  "h-10 w-full rounded-lg border border-line bg-white px-3 text-[14.5px] text-ink focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10";

/** Offer a few times; the candidate books one from their portal. */
export function OfferTimesDialog({ applicationId, candidateName, onClose, onOffered }: OfferTimesDialogProps) {
  const dialogRef = useDialog(onClose);
  const toast = useToast();
  const firstName = candidateName.split(" ")[0] || candidateName;
  const day = isoDate(nextWorkday());
  const [kind, setKind] = useState<InterviewKind>("VIDEO");
  const [duration, setDuration] = useState<number>(60);
  const [rows, setRows] = useState<SlotRow[]>(
    Array.from({ length: STARTING_ROWS }, (_, i) => ({ key: i, date: day, time: `${String(DEFAULT_HOURS[i]).padStart(2, "0")}:00` }))
  );
  const [location, setLocation] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const { user } = useUser();
  const canMakeTeams = Boolean(user?.microsoftConnected);
  const [makeTeams, setMakeTeams] = useState(true);
  const autoTeams = kind === "VIDEO" && canMakeTeams && makeTeams;
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const updateRow = (key: number, patch: Partial<SlotRow>) => setRows((r) => r.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const submit = async () => {
    setError(null);
    const slots = rows
      .filter((r) => r.date && r.time)
      .map((r) => new Date(`${r.date}T${r.time}`))
      .filter((d) => !Number.isNaN(d.getTime()))
      .map((d) => d.toISOString());
    setSaving(true);
    try {
      const res = await fetch(`/api/applications/${applicationId}/interview-proposals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: kind,
          durationMinutes: duration,
          slots,
          location,
          // No link means a Teams meeting is made when they book
          meetingUrl: autoTeams ? "" : meetingUrl,
          message,
        }),
      });
      const json: { success: boolean; error?: string } = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Couldn't offer those times");
      toast.success(`${firstName} can now pick a time from their portal`);
      await onOffered();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't offer those times");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="offer-times-title">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex max-h-[90vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl bg-white shadow-modal">
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <h2 id="offer-times-title" className="text-[17px] font-semibold text-ink">
              Let {firstName} pick a time
            </h2>
            <p className="mt-0.5 text-[14px] text-ink-muted">They&apos;ll see these times in their portal and book the one that suits them.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="btn btn-ghost btn-sm btn-icon -mr-2">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex flex-col gap-5 overflow-y-auto px-6 py-5">
          {error && (
            <div role="alert" className="rounded-xl border border-primary/20 bg-primary/[0.04] px-4 py-3 text-[14px] text-primary-700">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span className="text-[14px] font-medium text-ink" id="offer-kind">
                Interview
              </span>
              <div className="segmented w-full" role="radiogroup" aria-labelledby="offer-kind">
                {KINDS.map((k) => (
                  <button key={k.value} type="button" role="radio" aria-checked={kind === k.value} onClick={() => setKind(k.value)} className="segmented-item flex-1 whitespace-nowrap px-2">
                    {k.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1.5 text-[14px] font-medium text-ink">
              <label htmlFor="offer-times-length">Length</label>
              <Select
                id="offer-times-length"
                value={String(duration)}
                onChange={(v) => setDuration(Number(v))}
                options={PROPOSAL_DURATIONS.map((d) => ({ value: String(d), label: `${d} minutes` }))}
                className="font-normal"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <span className="text-[14px] font-medium text-ink">Times you can do</span>
              <span className="text-[12.5px] text-ink-muted">
                {MIN_PROPOSAL_SLOTS} to {MAX_PROPOSAL_SLOTS} times, your local time
              </span>
            </div>
            {rows.map((row, i) => (
              <div key={row.key} className="flex items-center gap-2">
                <input
                  type="date"
                  aria-label={`Date ${i + 1}`}
                  value={row.date}
                  min={isoDate(new Date())}
                  onChange={(e) => updateRow(row.key, { date: e.target.value })}
                  className={clsx(fieldClass, "flex-[3]")}
                />
                <input
                  type="time"
                  aria-label={`Time ${i + 1}`}
                  value={row.time}
                  step={900}
                  onChange={(e) => updateRow(row.key, { time: e.target.value })}
                  className={clsx(fieldClass, "flex-[2]")}
                />
                <button
                  type="button"
                  onClick={() => setRows((r) => r.filter((x) => x.key !== row.key))}
                  disabled={rows.length <= MIN_PROPOSAL_SLOTS}
                  aria-label={`Remove time ${i + 1}`}
                  className="btn btn-ghost btn-sm btn-icon shrink-0 disabled:opacity-30"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
            {rows.length < MAX_PROPOSAL_SLOTS && (
              <button
                type="button"
                onClick={() => {
                  const last = rows[rows.length - 1];
                  setRows([...rows, { key: Date.now(), date: last?.date ?? day, time: "" }]);
                }}
                className="btn btn-ghost btn-sm w-fit"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add a time
              </button>
            )}
          </div>

          {kind === "ONSITE" && (
            <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink">
              Where
              <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="SecureMax office, Riyadh" className={fieldClass} />
            </label>
          )}
          {kind === "VIDEO" && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface">
                  <TeamsLogo className="h-[22px] w-[22px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p id="teams-label" className="text-[14px] font-medium text-ink">
                    Make a Teams meeting
                  </p>
                  <p id="teams-help" className="text-[13px] text-ink-muted">
                    {canMakeTeams
                      ? `Made as soon as ${firstName} books, and the invite goes out from your mailbox.`
                      : "Connect Microsoft in Settings to make meetings automatically."}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoTeams}
                  aria-labelledby="teams-label"
                  aria-describedby="teams-help"
                  disabled={!canMakeTeams}
                  onClick={() => setMakeTeams((v) => !v)}
                  className={clsx(
                    "relative h-7 w-12 shrink-0 rounded-full p-0 transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                    autoTeams ? "bg-emerald-600" : "bg-line"
                  )}
                >
                  <span
                    className={clsx(
                      "absolute left-0 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform",
                      autoTeams ? "translate-x-[22px]" : "translate-x-0.5"
                    )}
                  />
                </button>
              </div>
              {!autoTeams && (
                <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink">
                  Your meeting link
                  <input
                    type="url"
                    value={meetingUrl}
                    onChange={(e) => setMeetingUrl(e.target.value)}
                    placeholder="https://teams.microsoft.com/..."
                    className={fieldClass}
                  />
                </label>
              )}
            </div>
          )}

          <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink">
            <span>
              Note for {firstName} <span className="font-normal text-ink-muted">(optional)</span>
            </span>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              placeholder="We'll talk through your recent projects and the team."
              className={clsx(fieldClass, "h-auto resize-none py-2.5 leading-relaxed")}
            />
          </label>
        </div>

        <footer className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="button" onClick={submit} disabled={saving} className="btn btn-primary">
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {saving ? "Sending" : "Offer these times"}
          </button>
        </footer>
      </div>
    </div>
  );
}
