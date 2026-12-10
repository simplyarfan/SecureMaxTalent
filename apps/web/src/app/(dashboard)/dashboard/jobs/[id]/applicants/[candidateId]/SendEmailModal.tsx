"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { Loader2, Send, X } from "lucide-react";
import useSWR from "swr";

import { generateGeneralEmail } from "@/lib/email-templates";
import { renderTemplate, templateForStage, type MessageTemplate } from "@/lib/message-templates";
import type { ApplicationData } from "./types";
import { useDialog } from "@/hooks/useDialog";

const COMPANY_FALLBACK = "SecureMax";
// Older callers pass OFFERED for the offer stage
const STAGE_ALIASES: Record<string, string> = { OFFERED: "OFFER" };

interface TemplatesResponse {
  success: boolean;
  data: { templates: MessageTemplate[]; companyName: string };
}

const fieldClass =
  "w-full rounded-lg border border-line bg-white px-3 text-[14.5px] text-ink focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10";

export default function SendEmailModal({
  applicationId,
  candidateName,
  candidateEmail,
  jobTitle,
  onClose,
  onSuccess,
  isSending,
  setIsSending,
  currentUser,
  stageChangeContext,
}: {
  applicationId: string;
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
  onClose: () => void;
  onSuccess: () => void;
  isSending: boolean;
  setIsSending: (value: boolean) => void;
  application?: ApplicationData | null;
  currentUser?: { fullName?: string; email?: string } | null;
  stageChangeContext?: string | null;
}) {
  const dialogRef = useDialog(onClose);
  const [subject, setSubject] = useState(`About your application for ${jobTitle}`);
  const [content, setContent] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [ccEmails, setCcEmails] = useState("");
  const [bccEmails, setBccEmails] = useState("");
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: templatesRes } = useSWR<TemplatesResponse>("/api/settings/templates");
  const templates = useMemo(() => templatesRes?.data.templates ?? [], [templatesRes]);
  const companyName = templatesRes?.data.companyName || COMPANY_FALLBACK;
  const senderName = currentUser?.fullName || "The Hiring Team";

  const applyTemplate = (template: MessageTemplate) => {
    const values = { candidateName, jobTitle, senderName, companyName };
    setTemplateId(template.id);
    setSubject(renderTemplate(template.subject, values));
    setContent(renderTemplate(template.body, values));
  };

  // When opened after a stage move, start from that stage's template
  useEffect(() => {
    if (!stageChangeContext || templates.length === 0 || templateId) return;
    const stage = STAGE_ALIASES[stageChangeContext] ?? stageChangeContext;
    const match = templateForStage(templates, stage);
    if (match) applyTemplate(match);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageChangeContext, templates]);

  const generatePreviewHTML = (): string => {
    const companyLogoUrl =
      typeof window !== "undefined" ? `${window.location.origin}/brand/securemax-logo.png` : "/brand/securemax-logo.png";
    return generateGeneralEmail({
      candidateName,
      candidateEmail: candidateEmail || "",
      jobTitle,
      companyName,
      companyLogoUrl,
      senderName,
      senderTitle: "Talent Acquisition",
      subject: subject || "Message",
      messageBody: content || "Your message will appear here.",
    });
  };

  const parseEmails = (emailString: string): string[] => {
    return emailString
      .split(/[,;]/)
      .map((e) => e.trim())
      .filter((e) => e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  };

  const handleSend = async () => {
    if (!subject.trim() || !content.trim()) {
      setError("Add a subject and a message first.");
      return;
    }

    setIsSending(true);
    setError(null);

    try {
      const htmlContent = generatePreviewHTML();

      const res = await fetch(`/api/applications/${applicationId}/communication`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: subject.trim(),
          content: htmlContent,
          templateType: "GENERAL",
          ccEmails: parseEmails(ccEmails),
          bccEmails: parseEmails(bccEmails),
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        onSuccess();
      } else {
        setError(data.error || "Failed to send email");
      }
    } catch {
      setError("The email didn't send. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="send-email-title">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-modal">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0">
            <h2 id="send-email-title" className="text-[17px] font-semibold text-ink">
              {stageChangeContext ? "Let them know" : "Email candidate"}
            </h2>
            <p className="mt-0.5 truncate text-[14px] text-ink-muted">
              To {candidateName} · {candidateEmail}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="btn btn-ghost btn-sm btn-icon -mr-2">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 md:grid-cols-2">
          {/* Compose */}
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-6 md:border-r md:border-line">
            {error && (
              <div role="alert" className="rounded-xl border border-primary/20 bg-primary/[0.04] px-4 py-3 text-[14px] text-primary-700">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="email-template" className="text-[14px] font-medium text-ink">
                  Template
                </label>
                <Link href="/dashboard/settings?tab=templates" className="text-[13px] text-ink-muted hover:text-ink hover:underline">
                  Manage templates
                </Link>
              </div>
              <select
                id="email-template"
                value={templateId}
                onChange={(e) => {
                  const t = templates.find((x) => x.id === e.target.value);
                  if (t) applyTemplate(t);
                  else setTemplateId("");
                }}
                className={clsx(fieldClass, "h-10")}
              >
                <option value="">Write from scratch</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="email-subject" className="text-[14px] font-medium text-ink">
                Subject
              </label>
              <input id="email-subject" type="text" value={subject} onChange={(e) => setSubject(e.target.value)} className={clsx(fieldClass, "h-10")} />
            </div>

            <div>
              <button type="button" onClick={() => setShowCcBcc((v) => !v)} className="text-[13px] font-medium text-ink-muted hover:text-ink">
                {showCcBcc ? "Hide CC and BCC" : "Add CC or BCC"}
              </button>
              {showCcBcc && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink">
                    CC
                    <input type="text" value={ccEmails} onChange={(e) => setCcEmails(e.target.value)} placeholder="name@company.com" className={clsx(fieldClass, "h-9 text-[14px]")} />
                  </label>
                  <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink">
                    BCC
                    <input type="text" value={bccEmails} onChange={(e) => setBccEmails(e.target.value)} placeholder="name@company.com" className={clsx(fieldClass, "h-9 text-[14px]")} />
                  </label>
                </div>
              )}
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-1.5">
              <label htmlFor="email-body" className="text-[14px] font-medium text-ink">
                Message
              </label>
              <textarea
                id="email-body"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write your message"
                rows={12}
                className={clsx(fieldClass, "min-h-[220px] flex-1 resize-none py-2.5 leading-relaxed")}
              />
            </div>
          </div>

          {/* Preview */}
          <div className="hidden min-h-0 flex-col bg-surface md:flex">
            <p className="eyebrow px-6 pb-2 pt-5">Preview</p>
            <div className="min-h-0 flex-1 overflow-auto px-6 pb-6">
              <iframe
                srcDoc={generatePreviewHTML()}
                className="h-full min-h-[480px] w-full rounded-xl border border-line bg-white"
                title="Email preview"
                sandbox="allow-same-origin"
              />
            </div>
          </div>
        </div>

        <footer className="flex shrink-0 justify-end gap-2 border-t border-line px-6 py-4">
          <button type="button" onClick={onClose} disabled={isSending} className="btn btn-secondary">
            Cancel
          </button>
          <button type="button" onClick={handleSend} disabled={!subject.trim() || !content.trim() || isSending} className="btn btn-primary">
            {isSending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            {isSending ? "Sending" : "Send email"}
          </button>
        </footer>
      </div>
    </div>
  );
}
