"use client";

import { useState } from "react";
import Link from "next/link";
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
  /** Outlook was connected before the app could read replies */
  repliesNeedReconnect?: boolean;
  onCompose: () => void;
  onSent: () => void;
}

const PREVIEW_CHARS = 140;

/** A one-line text preview of a message, skipping the logo and heading of our branded emails. */
function previewOf(m: CommunicationItem): string {
  if (m.bodyPreview) return m.bodyPreview.replace(/\s+/g, " ").trim().slice(0, PREVIEW_CHARS);
  if (!m.body) return "";
  const text = m.body
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  const greeting = text.search(/\b(Dear|Hi|Hello)\b/);
  return (greeting > 0 ? text.slice(greeting) : text).slice(0, PREVIEW_CHARS);
}

/** One message inside a conversation. Small row by default; click to read it in full. */
function MessageBlock({
  m,
  firstName,
  open,
  unread,
  onToggle,
}: {
  m: CommunicationItem;
  firstName: string;
  open: boolean;
  unread: boolean;
  onToggle: () => void;
}) {
  const who = m.isFromCandidate ? m.fromName || firstName : m.sentBy?.fullName || m.fromName || "Your team";
  return (
    <div className={clsx("rounded-xl border", unread ? "border-ink/20 bg-white" : "border-line bg-white")}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-surface/60"
      >
        <span
          className={clsx(
            "grid h-6 w-6 shrink-0 place-items-center rounded-full",
            m.isFromCandidate ? "bg-ink text-white" : "bg-surface text-ink-muted"
          )}
          aria-hidden="true"
        >
          {m.isFromCandidate ? <ArrowDownLeft className="h-3 w-3" /> : <ArrowUpRight className="h-3 w-3" />}
        </span>
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className={clsx("shrink-0 text-[13px] text-ink", unread ? "font-semibold" : "font-medium")}>{who}</span>
          {unread && (
            <span className="shrink-0 rounded-full bg-ink px-1.5 py-px text-[10.5px] font-medium text-white">Unread</span>
          )}
          {(m.hasAttachment || m.hasAttachments) && <Paperclip className="h-3 w-3 shrink-0 self-center text-ink-muted" aria-label="Has attachment" />}
          {!open && <span className={clsx("truncate text-[13px]", unread ? "text-ink" : "text-ink-soft")}>{previewOf(m)}</span>}
        </span>
        <span className="shrink-0 whitespace-nowrap text-[12px] text-ink-soft">{formatFullDateTime(m.sentAt)}</span>
      </button>
      {open && (
        <div className="border-t border-line px-3 pb-3 pt-3">
          {m.body ? (
            <EmailBodyFrame html={m.body} title={m.subject || "Email"} initialHeight={m.isFromCandidate ? 120 : 320} />
          ) : m.bodyPreview ? (
            <p className="whitespace-pre-wrap text-[14px] text-ink">{m.bodyPreview}</p>
          ) : (
            <p className="text-[13.5px] text-ink-muted">The full text of this email wasn&apos;t saved.</p>
          )}
        </div>
      )}
    </div>
  );
}

/** Every conversation with the candidate, latest activity first. Replies sit under the email they answer. */
export function ApplicantEmails({ applicationId, candidateName, items, loading, canReply, repliesNeedReconnect, onCompose, onSent }: ApplicantEmailsProps) {
  const toast = useToast();
  const [openId, setOpenId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  // Messages opened in full, and replies read here (Outlook keeps its own read state)
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const toggleMessage = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setSeen((prev) => new Set(prev).add(id));
  };
  const firstName = candidateName.split(" ")[0] || candidateName;

  const sendReply = async (thread: CommunicationItem, messageId: string) => {
    if (!reply.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/applications/${applicationId}/communication`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: reply, replyToMessageId: messageId, threadLogId: thread.id }),
      });
      const data: { success: boolean; error?: string } = await res.json();
      if (!data.success) throw new Error(data.error || "Couldn't send the reply");
      setReply("");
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
        <button type="button" onClick={onCompose} className="btn btn-dark btn-sm">
          <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Email {firstName}
        </button>
      </header>

      {repliesNeedReconnect && (
        <p className="border-b border-line bg-amber-50/60 px-5 py-2.5 text-[13px] text-amber-900">
          To see {firstName}&apos;s replies here, reconnect Microsoft in{" "}
          <Link href="/dashboard/settings" className="font-medium underline">
            Settings
          </Link>
          .
        </p>
      )}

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
          {items.map((thread) => {
            const open = openId === thread.id;
            const replies = thread.replies ?? [];
            const latest = replies[replies.length - 1];
            const lastFromCandidate = [...replies].reverse().find((r) => r.isFromCandidate);
            const unread = replies.some((r) => r.isFromCandidate && !r.isRead && !seen.has(r.id));
            const canAnswer = canReply && !!thread.canReplyInThread && !!lastFromCandidate;
            return (
              <li key={thread.id} className={clsx(thread.awaitingReply && "bg-amber-50/40")}>
                <button
                  type="button"
                  onClick={() => {
                    setOpenId(open ? null : thread.id);
                    setReply("");
                  }}
                  aria-expanded={open}
                  className="flex w-full items-start gap-3 px-5 py-4 text-left hover:bg-surface/60"
                >
                  <span
                    className={clsx(
                      "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full",
                      latest?.isFromCandidate ? "bg-ink text-white" : "bg-surface text-ink-muted"
                    )}
                    aria-hidden="true"
                  >
                    {latest?.isFromCandidate ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={clsx("truncate text-[14.5px] text-ink", unread ? "font-semibold" : "font-medium")}>
                        {thread.subject || "(no subject)"}
                      </span>
                      {replies.length > 0 && (
                        <span className="rounded-full bg-surface px-2 py-0.5 font-mono text-[11.5px] text-ink-muted">{replies.length + 1}</span>
                      )}
                      {thread.awaitingReply && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11.5px] font-medium text-amber-800">Needs a reply</span>
                      )}
                    </span>
                    <span className="text-[13px] text-ink-muted">
                      {latest
                        ? latest.isFromCandidate
                          ? `${firstName} replied`
                          : `Last reply by ${latest.fromName || "your team"}`
                        : `Sent by ${thread.sentBy?.fullName || thread.fromName || "your team"}`}
                    </span>
                    {!open && latest?.bodyPreview && <span className="mt-1 line-clamp-1 text-[13px] text-ink-soft">{latest.bodyPreview}</span>}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-[12.5px] text-ink-soft">{formatFullDateTime(latest?.sentAt ?? thread.sentAt)}</span>
                </button>

                {open && (
                  <div className="flex flex-col gap-2 px-5 pb-5 pl-16">
                    <MessageBlock
                      m={thread}
                      firstName={firstName}
                      open={expanded.has(thread.id)}
                      unread={false}
                      onToggle={() => toggleMessage(thread.id)}
                    />
                    {replies.map((r) => (
                      <MessageBlock
                        key={r.id}
                        m={r}
                        firstName={firstName}
                        open={expanded.has(r.id)}
                        unread={!!r.isFromCandidate && !r.isRead && !seen.has(r.id)}
                        onToggle={() => toggleMessage(r.id)}
                      />
                    ))}

                    {canAnswer && lastFromCandidate && (
                      <div className="mt-2">
                        <textarea
                          value={reply}
                          onChange={(e) => setReply(e.target.value)}
                          placeholder={`Reply to ${firstName}. The greeting and your signature are added for you.`}
                          aria-label="Reply"
                          rows={4}
                          className="w-full resize-none rounded-xl border border-line p-3 text-[14px] focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10"
                        />
                        <div className="mt-2 flex items-center justify-between gap-3">
                          <span className="text-[12.5px] text-ink-muted">Goes out in your branded email style, in this same conversation.</span>
                          <button
                            type="button"
                            onClick={() => sendReply(thread, lastFromCandidate.id)}
                            disabled={!reply.trim() || sending}
                            className="btn btn-dark"
                          >
                            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" aria-hidden="true" />}
                            Send reply
                          </button>
                        </div>
                      </div>
                    )}
                    {!thread.canReplyInThread && lastFromCandidate && (
                      <p className="text-[12.5px] text-ink-muted">
                        This conversation is in {thread.sentBy?.fullName || "a teammate"}&apos;s mailbox, so they reply to it.
                      </p>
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
