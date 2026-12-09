"use client";

import { useEffect, useState } from "react";
import { clsx } from "clsx";
import useSWR from "swr";
import { EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { EmailBodyFrame } from "@/components/ui/EmailBodyFrame";
import { useToast } from "@/contexts/ToastContext";

/** Short reasons shown as chips. The reason is kept on the record, never sent to the candidate. */
const REASONS = [
  "Not enough experience",
  "Skills don't match",
  "Salary too far apart",
  "Didn't pass the assessment",
  "Stronger candidates",
  "Role filled",
  "Stopped responding",
] as const;

const OTHER = "Something else";

interface RejectDialogProps {
  applicationId: string;
  candidateName: string;
  /** Stage the candidate is in now, kept for reporting */
  currentStatus: string;
  /** False when there is no email address to write to */
  canEmail?: boolean;
  onClose: () => void;
  /** Called after the rejection is saved (and the email sent, if chosen) */
  onDone: () => void | Promise<void>;
}

interface PreviewResponse {
  success: boolean;
  data?: { to: string | null; from: string; subject: string; html: string };
}

interface ApiResult {
  success: boolean;
  error?: string;
}

/**
 * One-step rejection: records the decision and, if ticked, emails the candidate
 * a polite note. The candidate can be reopened later from the pipeline.
 */
export function RejectDialog({
  applicationId,
  candidateName,
  currentStatus,
  canEmail = true,
  onClose,
  onDone,
}: RejectDialogProps) {
  const toast = useToast();
  const [reason, setReason] = useState<string>("");
  const [otherText, setOtherText] = useState("");
  const [sendEmail, setSendEmail] = useState(canEmail);
  const [saving, setSaving] = useState(false);

  const firstName = candidateName.split(" ")[0] || candidateName;
  const { data: preview } = useSWR<PreviewResponse>(canEmail ? `/api/applications/${applicationId}/rejection-email` : null);
  const mail = preview?.success ? preview.data : undefined;
  const finalReason = reason === OTHER ? otherText.trim() : reason;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const submit = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/applications/${applicationId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rejectedAtStage: currentStatus, rejectedReason: finalReason || undefined }),
      });
      const data: ApiResult = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Couldn't save the rejection");

      if (sendEmail) {
        const mail = await fetch(`/api/applications/${applicationId}/rejection-email`, { method: "POST" });
        const mailData: ApiResult = await mail.json().catch(() => ({ success: false }));
        if (mail.ok && mailData.success) {
          toast.success(`${candidateName} was rejected and emailed`);
        } else {
          toast.error(`${candidateName} was rejected, but the email didn't send. You can send it from their profile.`);
        }
      } else {
        toast.success(`${candidateName} was rejected. No email was sent.`);
      }
      await onDone();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save the rejection");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="reject-title">
      <button
        type="button"
        aria-label="Cancel"
        className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
        onClick={() => !saving && onClose()}
      />
      <div className="relative flex max-h-[92vh] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl bg-white shadow-modal">
        <div className="overflow-y-auto p-6">
        <h2 id="reject-title" className="text-[18px] font-semibold text-ink">
          Not moving forward with {firstName}?
        </h2>
        <p className="mt-1.5 text-[14px] text-ink-muted">
          They leave the pipeline and any upcoming interviews are cancelled. You can reopen them later.
        </p>

        {/* Reason: internal only */}
        <fieldset className="mt-5 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <legend className="sr-only">Reason, for your team only</legend>
          <p className="flex items-center gap-2 text-[14px] font-semibold text-ink">
            <Lock className="h-4 w-4 text-amber-700" aria-hidden="true" /> Reason, for your team only
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-amber-900">
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            {firstName} never sees this. It is not in the email. It only helps your team with reports.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[...REASONS, OTHER].map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={reason === r}
                onClick={() => setReason((cur) => (cur === r ? "" : r))}
                className={clsx(
                  "rounded-full border px-3 py-1.5 text-[13px] transition-colors",
                  reason === r ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:bg-surface"
                )}
              >
                {r}
              </button>
            ))}
          </div>
          {reason === OTHER && (
            <input
              autoFocus
              value={otherText}
              onChange={(e) => setOtherText(e.target.value)}
              placeholder="Add a short note for your team"
              aria-label="Other reason"
              className="mt-2.5 h-10 w-full rounded-lg border border-line bg-white px-3 text-[14px] focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10"
            />
          )}
        </fieldset>

        {/* Email to the candidate */}
        <div className="mt-4 rounded-xl border border-line">
          <label className={clsx("flex cursor-pointer items-start gap-3 p-4", !canEmail && "cursor-not-allowed opacity-60")}>
            <input
              type="checkbox"
              checked={sendEmail}
              disabled={!canEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-line accent-ink"
            />
            <span className="flex flex-col">
              <span className="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
                <Mail className="h-4 w-4" aria-hidden="true" /> Email {firstName} to let them know
              </span>
              <span className="text-[13px] text-ink-muted">
                {canEmail ? "This is exactly what they'll get, sent from your Outlook." : "There's no email address for this person."}
              </span>
            </span>
          </label>
          {sendEmail && canEmail && (
            <div className="border-t border-line">
              {mail ? (
                <>
                  <dl className="grid grid-cols-[64px_1fr] gap-y-1 px-4 py-3 text-[13px]">
                    <dt className="text-ink-soft">To</dt>
                    <dd className="truncate text-ink">{mail.to ?? "No address"}</dd>
                    <dt className="text-ink-soft">From</dt>
                    <dd className="truncate text-ink">{mail.from}</dd>
                    <dt className="text-ink-soft">Subject</dt>
                    <dd className="truncate font-medium text-ink">{mail.subject}</dd>
                  </dl>
                  <div className="max-h-[300px] overflow-y-auto border-t border-line bg-surface p-3">
                    <EmailBodyFrame html={mail.html} title="Rejection email preview" initialHeight={280} />
                  </div>
                </>
              ) : (
                <div className="grid place-items-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-ink-soft" />
                </div>
              )}
            </div>
          )}
        </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="h-10 rounded-lg border border-line px-4 text-[14px] font-medium text-ink hover:bg-surface disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving || (reason === OTHER && !otherText.trim())}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-[14px] font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {sendEmail ? "Reject and send email" : "Reject"}
          </button>
        </div>
      </div>
    </div>
  );
}
