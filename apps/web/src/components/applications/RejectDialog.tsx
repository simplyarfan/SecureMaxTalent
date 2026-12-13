"use client";

import { useEffect, useMemo, useState } from "react";
import { clsx } from "clsx";
import useSWR from "swr";
import { Loader2, Lock, RotateCcw } from "lucide-react";
import { EmailBodyFrame } from "@/components/ui/EmailBodyFrame";
import { useToast } from "@/contexts/ToastContext";
import { generatePlainLetterEmail } from "@/lib/email-templates";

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
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_COPY_RECIPIENTS = 10;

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
  data?: {
    to: string | null;
    from: string;
    subject: string;
    message: string;
    html: string;
    companyName: string | null;
    companyLogo: string | null;
  };
}

interface ApiResult {
  success: boolean;
  error?: string;
}

/** Splits "a@x.com, b@y.com" into addresses and says which one is wrong, if any. */
function parseAddresses(raw: string): { emails: string[]; error?: string } {
  const emails = raw
    .split(/[,;\s]+/)
    .map((e) => e.trim())
    .filter(Boolean);
  const bad = emails.find((e) => !EMAIL_PATTERN.test(e));
  if (bad) return { emails, error: `${bad} isn't a valid email address` };
  if (emails.length > MAX_COPY_RECIPIENTS) return { emails, error: `Up to ${MAX_COPY_RECIPIENTS} addresses` };
  return { emails };
}

/** One row of the email header: a label on the left, the field on the right. */
function HeaderRow({ label, htmlFor, children, error }: { label: string; htmlFor?: string; children: React.ReactNode; error?: string }) {
  return (
    <div className="border-b border-line px-4">
      <div className="flex min-h-[42px] items-center gap-3">
        <label htmlFor={htmlFor} className="w-14 shrink-0 text-[13px] text-ink-muted">
          {label}
        </label>
        <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
      </div>
      {error && (
        <p role="alert" className="-mt-1 pb-2 pl-[68px] text-[12.5px] text-primary-700">
          {error}
        </p>
      )}
    </div>
  );
}

const fieldClass =
  "h-9 w-full min-w-0 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-muted/70 focus:outline-none focus-visible:outline-none";

/**
 * One-step rejection: records the decision and, if ticked, emails the candidate.
 * The subject and text can be edited, and people can be added on Cc or Bcc.
 * The candidate can be reopened later from the pipeline.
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

  // The email as the recruiter is writing it
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [ccText, setCcText] = useState("");
  const [bccText, setBccText] = useState("");
  const [showCc, setShowCc] = useState(false);
  const [showBcc, setShowBcc] = useState(false);
  const [mode, setMode] = useState<"write" | "preview">("write");
  const [loadedDraft, setLoadedDraft] = useState(false);

  const firstName = candidateName.split(" ")[0] || candidateName;
  const { data: preview } = useSWR<PreviewResponse>(canEmail ? `/api/applications/${applicationId}/rejection-email` : null);
  const mail = preview?.success ? preview.data : undefined;
  const finalReason = reason === OTHER ? otherText.trim() : reason;

  // Start from the standard letter once it arrives
  useEffect(() => {
    if (mail && !loadedDraft) {
      setSubject(mail.subject);
      setMessage(mail.message);
      setLoadedDraft(true);
    }
  }, [mail, loadedDraft]);

  const cc = useMemo(() => parseAddresses(ccText), [ccText]);
  const bcc = useMemo(() => parseAddresses(bccText), [bccText]);
  const isEdited = !!mail && (subject !== mail.subject || message !== mail.message);

  const previewHtml = useMemo(
    () =>
      mode === "preview"
        ? generatePlainLetterEmail({
            message,
            companyName: mail?.companyName ?? undefined,
            // The app's own copy of the logo, so the preview always shows it
            companyLogoUrl: mail?.companyLogo ?? `${window.location.origin}/brand/securemax-logo.png`,
          })
        : "",
    [mode, message, mail]
  );

  const emailProblem = !sendEmail
    ? null
    : !mail
      ? "Loading the email"
      : !subject.trim()
        ? "Add a subject"
        : !message.trim()
          ? "Add a message"
          : cc.error || bcc.error || null;

  const resetDraft = () => {
    if (!mail) return;
    setSubject(mail.subject);
    setMessage(mail.message);
  };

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
        const sent = await fetch(`/api/applications/${applicationId}/rejection-email`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: subject.trim(),
            message: message.trim(),
            cc: cc.emails,
            bcc: bcc.emails,
          }),
        });
        const sentData: ApiResult = await sent.json().catch(() => ({ success: false }));
        if (sent.ok && sentData.success) {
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
      <div className="relative flex max-h-[92vh] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl bg-white shadow-modal">
        <div className="overflow-y-auto p-6">
          <h2 id="reject-title" className="text-[18px] font-semibold text-ink">
            Not moving forward with {firstName}?
          </h2>
          <p className="mt-1.5 text-[14px] text-ink-muted">
            They leave the pipeline and any upcoming interviews are cancelled. You can reopen them later.
          </p>

          {/* Reason: internal only */}
          <fieldset className="mt-5 overflow-hidden rounded-xl border border-dashed border-ink/25 bg-surface/70">
            <legend className="sr-only">Reason, for your team only</legend>
            <div className="flex items-center gap-2.5 border-b border-dashed border-ink/20 bg-ink/[0.04] px-4 py-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-ink px-2 py-1 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-white">
                <Lock className="h-3 w-3" aria-hidden="true" /> Internal
              </span>
              <span className="text-[13.5px] font-medium text-ink">
                Reason for your team only. {firstName} will never see this, and it&apos;s not in the email.
              </span>
            </div>
            <div className="px-4 pb-4 pt-3">
            <div className="flex flex-wrap gap-1.5">
              {[...REASONS, OTHER].map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={reason === r}
                  onClick={() => setReason((cur) => (cur === r ? "" : r))}
                  className={clsx("btn btn-sm", reason === r ? "btn-dark" : "btn-secondary")}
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
            </div>
          </fieldset>

          {/* Email to the candidate */}
          <div className="mt-6 flex items-center justify-between gap-3">
            <label className={clsx("flex cursor-pointer items-center gap-2.5", !canEmail && "cursor-not-allowed opacity-60")}>
              <input
                type="checkbox"
                checked={sendEmail}
                disabled={!canEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
                className="h-4 w-4 rounded border-line accent-ink"
              />
              <span className="text-[14px] font-semibold text-ink">Email {firstName}</span>
            </label>
            {sendEmail && canEmail && (
              <div role="tablist" aria-label="Email view" className="segmented">
                {(["write", "preview"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => setMode(m)}
                    className="segmented-item capitalize"
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>
          {!canEmail && <p className="mt-1 text-[13px] text-ink-muted">There&apos;s no email address for this person.</p>}

          {sendEmail && canEmail && (
            <div className="mt-3 overflow-hidden rounded-xl border border-line">
              {!mail ? (
                <div className="grid place-items-center py-10">
                  <Loader2 className="h-5 w-5 animate-spin text-ink-soft" />
                </div>
              ) : (
                <>
                  <HeaderRow label="From">
                    <span className="truncate text-[14px] text-ink-muted">{mail.from}</span>
                  </HeaderRow>
                  <HeaderRow label="To">
                    <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{mail.to ?? "No address"}</span>
                    {!showCc && (
                      <button type="button" onClick={() => setShowCc(true)} className="text-[13px] font-medium text-ink-muted hover:text-ink">
                        Cc
                      </button>
                    )}
                    {!showBcc && (
                      <button type="button" onClick={() => setShowBcc(true)} className="text-[13px] font-medium text-ink-muted hover:text-ink">
                        Bcc
                      </button>
                    )}
                  </HeaderRow>
                  {showCc && (
                    <HeaderRow label="Cc" htmlFor="reject-cc" error={cc.error}>
                      <input
                        id="reject-cc"
                        autoFocus
                        value={ccText}
                        onChange={(e) => setCcText(e.target.value)}
                        placeholder="name@company.com, another@company.com"
                        aria-invalid={!!cc.error}
                        className={fieldClass}
                      />
                    </HeaderRow>
                  )}
                  {showBcc && (
                    <HeaderRow label="Bcc" htmlFor="reject-bcc" error={bcc.error}>
                      <input
                        id="reject-bcc"
                        autoFocus={!showCc || !!ccText}
                        value={bccText}
                        onChange={(e) => setBccText(e.target.value)}
                        placeholder="Hidden from the other people on this email"
                        aria-invalid={!!bcc.error}
                        className={fieldClass}
                      />
                    </HeaderRow>
                  )}
                  <HeaderRow label="Subject" htmlFor="reject-subject">
                    <input
                      id="reject-subject"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className={clsx(fieldClass, "font-medium")}
                    />
                  </HeaderRow>

                  {mode === "write" ? (
                    <textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      aria-label="Message"
                      rows={13}
                      className="block w-full resize-y bg-white px-4 py-3.5 text-[14px] leading-relaxed text-ink outline-none focus:outline-none focus-visible:outline-none"
                    />
                  ) : (
                    <div className="max-h-[380px] overflow-y-auto bg-surface">
                      <EmailBodyFrame html={previewHtml} title="Email preview" initialHeight={360} />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 border-t border-line bg-surface/60 px-4 py-2.5 text-[12.5px] text-ink-muted">
                    <span>Sent under your name, and replies come back to you. Your logo and contact details are added.</span>
                    {isEdited && (
                      <button type="button" onClick={resetDraft} className="flex shrink-0 items-center gap-1 font-medium hover:text-ink">
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Use standard text
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-6 py-4">
          {emailProblem && mail && (
            <span className="mr-auto text-[13px] text-ink-muted">{emailProblem}</span>
          )}
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving || (reason === OTHER && !otherText.trim()) || !!emailProblem}
            className="btn btn-primary"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {sendEmail ? "Reject and send email" : "Reject"}
          </button>
        </div>
      </div>
    </div>
  );
}
