"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { ArrowDownLeft, ArrowUpRight, Loader2, Mail, Paperclip, Send } from "lucide-react";
import { EmailBodyFrame } from "@/components/ui/EmailBodyFrame";
import { useToast } from "@/contexts/ToastContext";
import type { CommunicationItem } from "./types";
import { formatFullDateTime } from "./types";

interface ApplicantEmailsProps {
  applicationId: string;
  candidateName: string;
  items: CommunicationItem[];
  loading: boolean;
  /** The recruiter's mailbox is connected, so replies can be sent */
  canReply: boolean;
  onCompose: () => void;
  onSent: () => void;
}

/** Every email to and from the candidate, newest first, with inline replies. */
export function ApplicantEmails({ applicationId, candidateName, items, loading, canReply, onCompose, onSent }: ApplicantEmailsProps) {
  const toast = useToast();
  const [openId, setOpenId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const firstName = candidateName.split(" ")[0] || candidateName;

  const sendReply = async (messageId: string) => {
    if (!reply.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/applications/${applicationId}/communication`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: reply, replyToMessageId: messageId }),
      });
      const data: { success: boolean; error?: string } = await res.json();
      if (!data.success) throw new Error(data.error || "Couldn't send the reply");
      setReply("");
      setOpenId(null);
      toast.success(`Reply sent to ${firstName}`);
      onSent();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the reply");
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-white">
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-ink">Emails</h2>
        <button type="button" onClick={onCompose} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-ink px-3 text-[13px] font-semibold text-white hover:bg-ink/85">
          <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Email {firstName}
        </button>
      </header>

      {loading && items.length === 0 ? (
        <div className="grid place-items-center py-14">
          <Loader2 className="h-5 w-5 animate-spin text-ink-soft" />
        </div>
      ) : items.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <Mail className="mx-auto h-6 w-6 text-ink-soft" aria-hidden="true" />
          <p className="mt-2 text-[14.5px] text-ink">No emails yet</p>
          <p className="text-[13.5px] text-ink-muted">Anything you send {firstName} from here, and their replies, shows up in this list.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((m) => {
            const open = openId === m.id;
            const needsReply = m.isFromCandidate && !m.hasReply;
            return (
              <li key={m.id} className={clsx(needsReply && "bg-amber-50/40")}>
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : m.id)}
                  aria-expanded={open}
                  className="flex w-full items-start gap-3 px-5 py-4 text-left hover:bg-surface/60"
                >
                  <span
                    className={clsx(
                      "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full",
                      m.isFromCandidate ? "bg-ink text-white" : "bg-surface text-ink-muted"
                    )}
                    aria-hidden="true"
                  >
                    {m.isFromCandidate ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={clsx("truncate text-[14.5px] text-ink", m.isFromCandidate && !m.isRead ? "font-semibold" : "font-medium")}>
                        {m.subject || "(no subject)"}
                      </span>
                      {needsReply && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11.5px] font-medium text-amber-800">Needs a reply</span>}
                    </span>
                    <span className="text-[13px] text-ink-muted">
                      {m.isFromCandidate ? `From ${m.fromName || m.from || firstName}` : `Sent by ${m.sentBy?.fullName || m.fromName || "your team"}`}
                      {(m.hasAttachment || m.hasAttachments) && (
                        <span className="ml-2 inline-flex items-center gap-1">
                          <Paperclip className="h-3 w-3" aria-hidden="true" /> {m.attachmentName || "Attachment"}
                        </span>
                      )}
                    </span>
                    {!open && m.bodyPreview && <span className="mt-1 line-clamp-1 text-[13px] text-ink-soft">{m.bodyPreview}</span>}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-[12.5px] text-ink-soft">{formatFullDateTime(m.sentAt)}</span>
                </button>

                {open && (
                  <div className="px-5 pb-5 pl-16">
                    {m.body ? (
                      <EmailBodyFrame html={m.body} title={m.subject || "Email"} />
                    ) : m.bodyPreview ? (
                      <p className="whitespace-pre-wrap text-[14px] text-ink">{m.bodyPreview}</p>
                    ) : (
                      <p className="text-[13.5px] text-ink-muted">The full text of this email wasn&apos;t saved.</p>
                    )}
                    {m.isFromCandidate && canReply && (
                      <div className="mt-4">
                        <textarea
                          value={reply}
                          onChange={(e) => setReply(e.target.value)}
                          placeholder={`Reply to ${firstName}…`}
                          aria-label="Reply"
                          rows={4}
                          className="w-full resize-none rounded-xl border border-line p-3 text-[14px] focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10"
                        />
                        <div className="mt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => sendReply(m.id)}
                            disabled={!reply.trim() || sending}
                            className="inline-flex h-9 items-center gap-2 rounded-lg bg-ink px-4 text-[13.5px] font-semibold text-white hover:bg-ink/85 disabled:opacity-50"
                          >
                            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" aria-hidden="true" />}
                            Send reply
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
