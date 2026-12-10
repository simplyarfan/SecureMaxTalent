"use client";

import { useRef, useState } from "react";
import { clsx } from "clsx";
import { ArrowLeft, ArrowRight, CalendarCheck, CalendarClock, Check, Loader2, MapPin, Paperclip, Phone, Plus, Trash2, Video, X } from "lucide-react";

import { useToast } from "@/contexts/ToastContext";
import { useUser } from "@/contexts/UserContext";
import { MAX_PROPOSAL_SLOTS, MIN_PROPOSAL_SLOTS, PROPOSAL_DURATIONS } from "@/lib/interview-proposals";
import { useDialog } from "@/hooks/useDialog";
import { Select } from "@/components/ui/Select";
import { TeamsLogo } from "@/components/ui/TeamsLogo";

import type { LucideIcon } from "lucide-react";

type InterviewKind = "VIDEO" | "PHONE_SCREEN" | "ONSITE";
type Mode = "pick" | "offer";
type Step = 0 | 1 | 2;

const KINDS: { value: InterviewKind; label: string; icon: LucideIcon }[] = [
  { value: "VIDEO", label: "Video", icon: Video },
  { value: "PHONE_SCREEN", label: "Phone", icon: Phone },
  { value: "ONSITE", label: "In person", icon: MapPin },
];

const STEPS = ["How", "When", "Details"] as const;
const DEFAULT_DURATION = 60;
const OFFER_START_HOURS = [10, 13, 15];
const TIME_STEP_SECONDS = 15 * 60;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface SlotRow {
  key: number;
  date: string;
  time: string;
}

interface Attachment {
  name: string;
  base64: string;
  contentType: string;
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

function parseEmails(value: string): string[] {
  return value
    .split(/[,;]/)
    .map((e) => e.trim())
    .filter((e) => EMAIL_PATTERN.test(e));
}

function toIso(date: string, time: string): Date | null {
  if (!date || !time) return null;
  const d = new Date(`${date}T${time}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const fieldClass =
  "h-10 w-full rounded-lg border border-line bg-white px-3 text-[14.5px] text-ink focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10";
const labelClass = "flex flex-col gap-1.5 text-[14px] font-medium text-ink";

interface ScheduleInterviewDialogProps {
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  /** Letting them pick from a few times only makes sense before an offer */
  canOfferTimes: boolean;
  onClose: () => void;
  onDone: () => void | Promise<unknown>;
}

/**
 * One place to set up an interview, a step at a time:
 * 1. how (video, phone, in person), how long, and who picks the time
 * 2. the time, or a few times they choose from in their portal
 * 3. the meeting link or place, a note, and anything else for the invite
 */
export function ScheduleInterviewDialog({ applicationId, candidateName, jobTitle, canOfferTimes, onClose, onDone }: ScheduleInterviewDialogProps) {
  const dialogRef = useDialog(onClose);
  const toast = useToast();
  const { user } = useUser();
  const firstName = candidateName.split(" ")[0] || candidateName;
  const canMakeTeams = Boolean(user?.microsoftConnected);
  const firstDay = isoDate(nextWorkday());
  const today = isoDate(new Date());

  const [step, setStep] = useState<Step>(0);
  const [kind, setKind] = useState<InterviewKind>("VIDEO");
  const [duration, setDuration] = useState<number>(DEFAULT_DURATION);
  const [mode, setMode] = useState<Mode>("pick");

  const [date, setDate] = useState(firstDay);
  const [time, setTime] = useState("10:00");
  const [rows, setRows] = useState<SlotRow[]>(
    OFFER_START_HOURS.map((h, i) => ({ key: i, date: firstDay, time: `${String(h).padStart(2, "0")}:00` }))
  );

  const [makeTeams, setMakeTeams] = useState(true);
  const autoTeams = kind === "VIDEO" && canMakeTeams && makeTeams;
  const [meetingUrl, setMeetingUrl] = useState("");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const [showExtras, setShowExtras] = useState(false);
  const [cc, setCc] = useState("");
  const [bcc, setBcc] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const updateRow = (key: number, patch: Partial<SlotRow>) => setRows((r) => r.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  /** Checks the current step; returns a message when it can't move on. */
  const problemWithStep = (s: Step): string | null => {
    if (s !== 1) return null;
    const now = Date.now();
    if (mode === "pick") {
      const at = toIso(date, time);
      if (!at) return "Pick a date and a time.";
      if (at.getTime() <= now) return "Pick a time in the future.";
      return null;
    }
    const slots = rows.map((r) => toIso(r.date, r.time)).filter((d): d is Date => d !== null);
    if (slots.length < MIN_PROPOSAL_SLOTS) return `Offer at least ${MIN_PROPOSAL_SLOTS} times.`;
    if (slots.some((d) => d.getTime() <= now)) return "Every time needs to be in the future.";
    return null;
  };

  const goNext = () => {
    const problem = problemWithStep(step);
    setError(problem);
    if (!problem && step < 2) setStep((step + 1) as Step);
  };

  const goBack = () => {
    setError(null);
    if (step > 0) setStep((step - 1) as Step);
  };

  const onFiles = (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setError(`"${file.name}" is over 10 MB.`);
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = String(reader.result).split(",")[1] ?? "";
        setAttachments((prev) => [...prev, { name: file.name, base64, contentType: file.type || "application/octet-stream" }]);
      };
      reader.readAsDataURL(file);
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async () => {
    const problem = problemWithStep(1);
    if (problem) {
      setError(problem);
      setStep(1);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const ownLink = autoTeams ? "" : meetingUrl.trim();
      const res =
        mode === "pick"
          ? await fetch(`/api/applications/${applicationId}/interviews`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: kind,
                scheduledAt: toIso(date, time)?.toISOString(),
                durationMinutes: duration,
                notes: note.trim() || undefined,
                sendInvite: true,
                location: kind === "ONSITE" ? location.trim() || undefined : undefined,
                makeTeams: autoTeams,
                meetingUrl: ownLink || undefined,
                ccEmails: parseEmails(cc),
                bccEmails: parseEmails(bcc),
                extraAttachments: attachments.map((a) => ({ name: a.name, contentType: a.contentType, contentBytes: a.base64 })),
              }),
            })
          : await fetch(`/api/applications/${applicationId}/interview-proposals`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: kind,
                durationMinutes: duration,
                slots: rows
                  .map((r) => toIso(r.date, r.time))
                  .filter((d): d is Date => d !== null)
                  .map((d) => d.toISOString()),
                location: kind === "ONSITE" ? location : "",
                // No link means a Teams meeting is made when they book
                meetingUrl: kind === "VIDEO" ? ownLink : "",
                message: note,
              }),
            });
      const json: { success: boolean; error?: string } = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Couldn't set up the interview");
      toast.success(mode === "pick" ? `Interview booked, and ${firstName} has the invite` : `${firstName} can now pick a time from their portal`);
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't set up the interview");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="schedule-title">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex max-h-[90vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl bg-white shadow-modal">
        <header className="border-b border-line px-6 pb-4 pt-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="schedule-title" className="text-[17px] font-semibold text-ink">
                Interview {firstName}
              </h2>
              <p className="mt-0.5 truncate text-[14px] text-ink-muted">{jobTitle}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="btn btn-ghost btn-sm btn-icon -mr-2">
              <X className="h-4 w-4" />
            </button>
          </div>
          {/* Where they are in the three steps */}
          <ol className="mt-4 grid grid-cols-3 gap-1.5" aria-label="Steps">
            {STEPS.map((label, i) => (
              <li key={label} className="flex flex-col gap-1.5" aria-current={i === step ? "step" : undefined}>
                <span className={clsx("h-1 rounded-full", i <= step ? "bg-ink" : "bg-line")} />
                <span className={clsx("text-[12.5px]", i === step ? "font-medium text-ink" : "text-ink-muted")}>
                  {i + 1}. {label}
                </span>
              </li>
            ))}
          </ol>
        </header>

        <div className="flex flex-col gap-5 overflow-y-auto px-6 py-5">
          {error && (
            <div role="alert" className="rounded-xl border border-primary/20 bg-primary/[0.04] px-4 py-3 text-[14px] text-primary-700">
              {error}
            </div>
          )}

          {step === 0 && (
            <>
              <div className="flex flex-col gap-1.5">
                <span className="text-[14px] font-medium text-ink" id="schedule-kind">
                  Type
                </span>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="schedule-kind">
                  {KINDS.map((k) => {
                    const Icon = k.icon;
                    const on = kind === k.value;
                    return (
                      <button
                        key={k.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setKind(k.value)}
                        className={clsx(
                          "flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl border text-[14px] font-medium transition-colors",
                          on ? "border-ink bg-ink/[0.03] text-ink ring-1 ring-ink" : "border-line text-ink-muted hover:border-ink/30 hover:text-ink"
                        )}
                      >
                        {k.value === "VIDEO" ? <TeamsLogo className="h-5 w-5" /> : <Icon className="h-5 w-5" aria-hidden="true" />}
                        {k.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={labelClass}>
                <label htmlFor="schedule-length">Length</label>
                <Select
                  id="schedule-length"
                  value={String(duration)}
                  onChange={(v) => setDuration(Number(v))}
                  options={PROPOSAL_DURATIONS.map((d) => ({ value: String(d), label: `${d} minutes` }))}
                  className="font-normal"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[14px] font-medium text-ink" id="schedule-who">
                  Who picks the time?
                </span>
                <div className="grid gap-2" role="radiogroup" aria-labelledby="schedule-who">
                  {(
                    [
                      { value: "pick", icon: CalendarCheck, title: "I'll pick the time", body: `Book it now. ${firstName} gets the invite straight away.` },
                      { value: "offer", icon: CalendarClock, title: `Let ${firstName} choose`, body: "Offer a few times. They book one from their portal." },
                    ] as const
                  ).map((o) => {
                    const on = mode === o.value;
                    const disabled = o.value === "offer" && !canOfferTimes;
                    return (
                      <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        disabled={disabled}
                        onClick={() => setMode(o.value)}
                        className={clsx(
                          "flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                          on ? "border-ink ring-1 ring-ink" : "border-line hover:border-ink/30"
                        )}
                      >
                        <o.icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ink" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14.5px] font-medium text-ink">{o.title}</span>
                          <span className="block text-[13px] text-ink-muted">{disabled ? "Not available once they're at the offer stage." : o.body}</span>
                        </span>
                        <span className={clsx("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border", on ? "border-ink bg-ink text-white" : "border-line")}>
                          {on && <Check className="h-3 w-3" aria-hidden="true" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {step === 1 && mode === "pick" && (
            <div className="grid grid-cols-[3fr_2fr] gap-3">
              <label className={labelClass}>
                Date
                <input type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} className={clsx(fieldClass, "font-normal")} />
              </label>
              <label className={labelClass}>
                Time
                <input type="time" value={time} step={TIME_STEP_SECONDS} onChange={(e) => setTime(e.target.value)} className={clsx(fieldClass, "font-normal")} />
              </label>
              <p className="col-span-2 text-[13px] text-ink-muted">Your local time. {duration} minutes.</p>
            </div>
          )}

          {step === 1 && mode === "offer" && (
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
                    min={today}
                    onChange={(e) => updateRow(row.key, { date: e.target.value })}
                    className={clsx(fieldClass, "flex-[3]")}
                  />
                  <input
                    type="time"
                    aria-label={`Time ${i + 1}`}
                    value={row.time}
                    step={TIME_STEP_SECONDS}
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
                    setRows([...rows, { key: Date.now(), date: last?.date ?? firstDay, time: "" }]);
                  }}
                  className="btn btn-ghost btn-sm w-fit"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" /> Add a time
                </button>
              )}
            </div>
          )}

          {step === 2 && (
            <>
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
                        {!canMakeTeams
                          ? "Connect Microsoft in Settings to make meetings automatically."
                          : mode === "pick"
                            ? "Made now, and the invite goes out from your mailbox."
                            : `Made as soon as ${firstName} books, and the invite goes out from your mailbox.`}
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
                    <label className={labelClass}>
                      Your meeting link
                      <input
                        type="url"
                        value={meetingUrl}
                        onChange={(e) => setMeetingUrl(e.target.value)}
                        placeholder="https://teams.microsoft.com/..."
                        className={clsx(fieldClass, "font-normal")}
                      />
                    </label>
                  )}
                </div>
              )}

              {kind === "ONSITE" && (
                <label className={labelClass}>
                  Where
                  <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="SecureMax office, Riyadh" className={clsx(fieldClass, "font-normal")} />
                </label>
              )}

              <label className={labelClass}>
                <span>
                  Note for {firstName} <span className="font-normal text-ink-muted">(optional)</span>
                </span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder="We'll talk through your recent projects and the team."
                  className={clsx(fieldClass, "h-auto resize-none py-2.5 font-normal leading-relaxed")}
                />
              </label>

              {mode === "pick" && (
                <div className="flex flex-col gap-3">
                  {!showExtras ? (
                    <button type="button" onClick={() => setShowExtras(true)} className="btn btn-ghost btn-sm w-fit">
                      <Plus className="h-4 w-4" aria-hidden="true" /> Add people or files to the invite
                    </button>
                  ) : (
                    <>
                      <label className={labelClass}>
                        <span>
                          Cc <span className="font-normal text-ink-muted">(comma separated)</span>
                        </span>
                        <input value={cc} onChange={(e) => setCc(e.target.value)} placeholder="manager@company.com" className={clsx(fieldClass, "font-normal")} />
                      </label>
                      <label className={labelClass}>
                        Bcc
                        <input value={bcc} onChange={(e) => setBcc(e.target.value)} placeholder="Hidden from everyone else" className={clsx(fieldClass, "font-normal")} />
                      </label>
                      <div className="flex flex-col gap-2">
                        <input ref={fileRef} type="file" multiple hidden onChange={(e) => onFiles(e.target.files)} accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg" />
                        <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-secondary btn-sm w-fit">
                          <Paperclip className="h-4 w-4" aria-hidden="true" /> Attach files
                        </button>
                        {attachments.map((a, i) => (
                          <div key={`${a.name}-${i}`} className="flex items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-[13.5px] text-ink">
                            <span className="truncate">{a.name}</span>
                            <button
                              type="button"
                              onClick={() => setAttachments((prev) => prev.filter((_, j) => j !== i))}
                              aria-label={`Remove ${a.name}`}
                              className="btn btn-ghost btn-sm btn-icon"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-line px-6 py-4">
          {step > 0 ? (
            <button type="button" onClick={goBack} className="btn btn-ghost">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
            </button>
          ) : (
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Cancel
            </button>
          )}
          {step < 2 ? (
            <button type="button" onClick={goNext} className="btn btn-dark">
              Continue <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button type="button" onClick={submit} disabled={saving} className="btn btn-primary">
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {mode === "pick" ? (saving ? "Booking" : "Book interview") : saving ? "Sending" : "Offer these times"}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
