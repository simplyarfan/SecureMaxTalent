"use client";

import { useState } from "react";
import { Loader2, StickyNote } from "lucide-react";
import { getInitials } from "@/lib/shared-utils";
import { useToast } from "@/contexts/ToastContext";
import type { Activity, Note } from "./types";
import { formatFullDateTime } from "./types";

interface ApplicantNotesProps {
  applicationId: string;
  notes: Note[];
  canWrite: boolean;
  onAdded: () => void | Promise<unknown>;
}

/** Private team notes about the candidate. */
export function ApplicantNotes({ applicationId, notes, canWrite, onAdded }: ApplicantNotesProps) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!text.trim() || saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/applications/${applicationId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text.trim() }),
      });
      if (!res.ok) throw new Error();
      setText("");
      await onAdded();
    } catch {
      toast.error("Couldn't save the note");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-white">
      <header className="border-b border-line px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-ink">Notes</h2>
        <p className="text-[13px] text-ink-muted">Only your team sees these.</p>
      </header>

      {canWrite && (
        <div className="border-b border-line p-5">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
            }}
            placeholder="What did you think? Anything the next person should know?"
            aria-label="New note"
            rows={3}
            className="w-full resize-none rounded-xl border border-line p-3 text-[14px] focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10"
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[12px] text-ink-soft">Ctrl + Enter to save</span>
            <button
              type="button"
              onClick={save}
              disabled={!text.trim() || saving}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-ink px-4 text-[13.5px] font-semibold text-white hover:bg-ink/85 disabled:opacity-40"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save note
            </button>
          </div>
        </div>
      )}

      {notes.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <StickyNote className="mx-auto h-6 w-6 text-ink-soft" aria-hidden="true" />
          <p className="mt-2 text-[14px] text-ink-muted">No notes yet.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {notes.map((n) => (
            <li key={n.id} className="flex gap-3 px-5 py-4">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface text-[11.5px] font-semibold text-ink-muted">
                {getInitials(n.user.fullName)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px]">
                  <span className="font-medium text-ink">{n.user.fullName}</span>{" "}
                  <span className="text-ink-soft">{formatFullDateTime(n.createdAt)}</span>
                </p>
                <p className="mt-0.5 whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink">{n.content}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Plain-English labels for the activity log. */
function describe(type: string): string {
  const t = type.toUpperCase();
  if (t.startsWith("STATUS_CHANGED_TO_")) {
    const stage = t.replace("STATUS_CHANGED_TO_", "");
    const names: Record<string, string> = {
      NEW: "New",
      SCREENING: "Screening",
      INTERVIEW: "Interview",
      OFFER: "Offer",
      HIRED: "Hired",
      REJECTED: "Rejected",
      WITHDRAWN: "Withdrawn",
      HIRED_ELSEWHERE: "Hired for another job",
    };
    return `Moved to ${names[stage] ?? stage.toLowerCase()}`;
  }
  const map: Record<string, string> = {
    APPLICATION_SUBMITTED: "Applied",
    CANDIDATE_ADDED: "Added to this job",
    APPLICATION_REJECTED: "Rejected",
    REJECTION_EMAIL_SENT: "Rejection email sent",
    INTERVIEW_SCHEDULED: "Interview booked",
    INTERVIEW_RESCHEDULED: "Interview moved",
    INTERVIEW_CANCELLED: "Interview cancelled",
    INTERVIEW_COMPLETED: "Interview done",
    EMAIL_SENT: "Email sent",
    EMAIL_REPLIED: "Replied to an email",
    NOTE_ADDED: "Note added",
    DOCUMENT_UPLOADED: "File added",
    ATTACHMENT_ADDED: "File added",
    ATTACHMENT_REMOVED: "File removed",
    AI_ANALYSIS_RUN: "AI match checked",
    AI_MATCH_COMPLETED: "AI match checked",
    OFFER_SENT: "Offer sent",
    OFFER_ACCEPTED: "Offer accepted",
    OFFER_DECLINED: "Offer declined",
  };
  if (map[t]) return map[t];
  const words = t.replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A simple timeline of everything that happened on this application. */
export function ApplicantActivity({ activities }: { activities: Activity[] }) {
  return (
    <section className="rounded-2xl border border-line bg-white">
      <header className="border-b border-line px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-ink">History</h2>
      </header>
      {activities.length === 0 ? (
        <p className="px-6 py-12 text-center text-[14px] text-ink-muted">Nothing has happened yet.</p>
      ) : (
        <ol className="relative px-5 py-4">
          <span className="absolute bottom-6 left-[27px] top-6 w-px bg-line" aria-hidden="true" />
          {activities.map((a) => (
            <li key={a.id} className="relative flex items-start gap-4 py-2.5">
              <span className="relative z-10 mt-1.5 h-[9px] w-[9px] shrink-0 rounded-full border-2 border-white bg-ink-soft ring-1 ring-line" aria-hidden="true" />
              <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4">
                <span className="text-[14px] text-ink">
                  {describe(a.type)}
                  {a.user && <span className="text-ink-muted"> by {a.user}</span>}
                </span>
                <span className="whitespace-nowrap text-[12.5px] text-ink-soft">{formatFullDateTime(a.timestamp)}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
