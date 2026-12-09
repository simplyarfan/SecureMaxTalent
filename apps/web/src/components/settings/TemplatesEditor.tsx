"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { Loader2, Plus, Trash2 } from "lucide-react";
import useSWR from "swr";

import { useToast } from "@/contexts/ToastContext";
import { useUser } from "@/contexts/UserContext";
import {
  MAX_TEMPLATE_BODY,
  MAX_TEMPLATE_NAME,
  MAX_TEMPLATES,
  MERGE_FIELDS,
  TEMPLATE_STAGES,
  renderTemplate,
  type MessageTemplate,
  type TemplateStage,
} from "@/lib/message-templates";

interface TemplatesResponse {
  success: boolean;
  data: { templates: MessageTemplate[]; companyName: string };
}

const STAGE_LABELS: Record<TemplateStage, string> = {
  NEW: "New",
  SCREENING: "Screening",
  INTERVIEW: "Interview",
  OFFER: "Offer",
  HIRED: "Hired",
  REJECTED: "Rejected",
};

const PREVIEW_CANDIDATE = "Faisal Rahman";
const PREVIEW_JOB = "Cyber Security Analyst";
const EDITOR_ROLES = ["ADMIN", "RECRUITER"];

const inputClass =
  "h-10 w-full rounded-lg border border-line bg-white px-3 text-[14.5px] text-ink focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10 disabled:bg-surface disabled:text-ink-muted";

function newId(): string {
  return `tpl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Settings tab: the company's reusable candidate emails, with merge fields and a live preview. */
export function TemplatesEditor() {
  const toast = useToast();
  const { user } = useUser();
  const canEdit = !!user && EDITOR_ROLES.includes(user.role);
  const { data, mutate } = useSWR<TemplatesResponse>("/api/settings/templates");
  const [draft, setDraft] = useState<MessageTemplate[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  // Start editing from the saved list
  useEffect(() => {
    if (data?.data && draft === null) {
      setDraft(data.data.templates);
      setSelectedId(data.data.templates[0]?.id ?? null);
    }
  }, [data, draft]);

  const saved = data?.data.templates;
  const dirty = useMemo(() => JSON.stringify(saved) !== JSON.stringify(draft), [saved, draft]);
  const selected = draft?.find((t) => t.id === selectedId) ?? null;

  if (!draft) {
    return <div className="h-[420px] animate-pulse rounded-2xl border border-line bg-white" />;
  }

  const update = (patch: Partial<MessageTemplate>) => {
    if (!selected) return;
    setDraft(draft.map((t) => (t.id === selected.id ? { ...t, ...patch } : t)));
  };

  // Only one template per stage: picking a stage frees it from any other template
  const setStage = (stage: TemplateStage | null) => {
    if (!selected) return;
    setDraft(
      draft.map((t) => {
        if (t.id === selected.id) return { ...t, stage };
        return stage && t.stage === stage ? { ...t, stage: null } : t;
      })
    );
  };

  const add = () => {
    const template: MessageTemplate = { id: newId(), name: "New template", stage: null, subject: "About {{job_title}}", body: "" };
    setDraft([...draft, template]);
    setSelectedId(template.id);
  };

  const remove = async () => {
    if (!selected) return;
    const ok = await toast.confirm({
      title: `Delete "${selected.name}"?`,
      message: "It disappears for everyone on the team after you save.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    const rest = draft.filter((t) => t.id !== selected.id);
    setDraft(rest);
    setSelectedId(rest[0]?.id ?? null);
  };

  const insertField = (token: string) => {
    if (!selected) return;
    const el = bodyRef.current;
    const start = el?.selectionStart ?? selected.body.length;
    const end = el?.selectionEnd ?? selected.body.length;
    update({ body: selected.body.slice(0, start) + token + selected.body.slice(end) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/settings/templates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templates: draft }),
      });
      const json: { success: boolean; error?: string; data?: { templates: MessageTemplate[] } } = await res.json();
      if (!res.ok || !json.success || !json.data) throw new Error(json.error || "Couldn't save templates");
      await mutate({ success: true, data: { templates: json.data.templates, companyName: data?.data.companyName ?? "" } }, false);
      setDraft(json.data.templates);
      toast.success("Templates saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save templates");
    } finally {
      setSaving(false);
    }
  };

  const preview = selected
    ? {
        subject: renderTemplate(selected.subject, {
          candidateName: PREVIEW_CANDIDATE,
          jobTitle: PREVIEW_JOB,
          senderName: user?.fullName || "You",
          companyName: data?.data.companyName || "SecureMax",
        }),
        body: renderTemplate(selected.body, {
          candidateName: PREVIEW_CANDIDATE,
          jobTitle: PREVIEW_JOB,
          senderName: user?.fullName || "You",
          companyName: data?.data.companyName || "SecureMax",
        }),
      }
    : null;

  return (
    <section className="rounded-2xl border border-line bg-white">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line p-6">
        <div>
          <h2 className="text-[17px] font-semibold text-ink">Email templates</h2>
          <p className="mt-1 max-w-[520px] text-[14px] text-ink-muted">
            Reusable emails for candidates. Link one to a stage and it&apos;s filled in for you when someone moves there.
          </p>
        </div>
        {canEdit && (
          <button type="button" onClick={save} disabled={!dirty || saving} className={clsx("btn", dirty ? "btn-primary" : "btn-secondary")}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {saving ? "Saving" : dirty ? "Save changes" : "Saved"}
          </button>
        )}
      </header>

      <div className="grid md:grid-cols-[240px_minmax(0,1fr)]">
        {/* Template list */}
        <div className="border-b border-line p-3 md:border-b-0 md:border-r">
          <ul className="flex flex-col gap-0.5" aria-label="Templates">
            {draft.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  aria-current={t.id === selectedId ? "true" : undefined}
                  className={clsx(
                    "flex w-full flex-col items-start gap-0.5 rounded-lg px-3 py-2 text-left transition-colors",
                    t.id === selectedId ? "bg-black/[0.05]" : "hover:bg-black/[0.03]"
                  )}
                >
                  <span className="w-full truncate text-[14px] font-medium text-ink">{t.name || "Untitled"}</span>
                  <span className="text-[12.5px] text-ink-muted">{t.stage ? `When moved to ${STAGE_LABELS[t.stage]}` : "Any time"}</span>
                </button>
              </li>
            ))}
          </ul>
          {canEdit && draft.length < MAX_TEMPLATES && (
            <button type="button" onClick={add} className="btn btn-ghost btn-sm mt-2 w-full justify-start">
              <Plus className="h-4 w-4" aria-hidden="true" />
              New template
            </button>
          )}
        </div>

        {/* Editor + preview */}
        {selected ? (
          <div className="grid gap-6 p-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <fieldset disabled={!canEdit} className="flex min-w-0 flex-col gap-4">
              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink">
                Name
                <input className={inputClass} value={selected.name} maxLength={MAX_TEMPLATE_NAME} onChange={(e) => update({ name: e.target.value })} />
              </label>

              <div className="flex flex-col gap-1.5">
                <span className="text-[14px] font-medium text-ink" id="tpl-stage">
                  Suggest when moved to
                </span>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="tpl-stage">
                  {[null, ...TEMPLATE_STAGES].map((stage) => (
                    <button
                      key={stage ?? "none"}
                      type="button"
                      role="radio"
                      aria-checked={selected.stage === stage}
                      onClick={() => setStage(stage)}
                      className={clsx(
                        "h-8 rounded-full border px-3 text-[13px] font-medium transition-colors",
                        selected.stage === stage ? "border-ink bg-ink text-white" : "border-line text-ink-muted hover:border-[#c6c6cd] hover:text-ink"
                      )}
                    >
                      {stage ? STAGE_LABELS[stage] : "No stage"}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink">
                Subject
                <input className={inputClass} value={selected.subject} onChange={(e) => update({ subject: e.target.value })} />
              </label>

              <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink">
                Message
                <textarea
                  ref={bodyRef}
                  rows={11}
                  maxLength={MAX_TEMPLATE_BODY}
                  className="w-full resize-y rounded-lg border border-line bg-white px-3 py-2.5 text-[14.5px] leading-relaxed text-ink focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10 disabled:bg-surface"
                  value={selected.body}
                  onChange={(e) => update({ body: e.target.value })}
                />
              </label>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[12.5px] text-ink-muted">Insert</span>
                {MERGE_FIELDS.map((f) => (
                  <button
                    key={f.token}
                    type="button"
                    onClick={() => insertField(f.token)}
                    className="h-7 rounded-md bg-black/[0.04] px-2 text-[12.5px] font-medium text-ink-muted transition-colors hover:bg-black/[0.07] hover:text-ink"
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {canEdit && (
                <button type="button" onClick={remove} className="btn btn-ghost btn-sm w-fit text-primary hover:text-primary">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Delete template
                </button>
              )}
            </fieldset>

            {preview && (
              <div className="min-w-0">
                <p className="eyebrow mb-2">Preview</p>
                <p className="mb-3 text-[12.5px] text-ink-muted">The greeting and your signature are added for you.</p>
                <div className="rounded-xl border border-line bg-surface p-5">
                  <p className="text-[12.5px] text-ink-muted">To {PREVIEW_CANDIDATE}</p>
                  <p className="mt-1 text-[15px] font-semibold text-ink">{preview.subject}</p>
                  <p className="mt-4 text-[14px] text-ink-muted">Dear {PREVIEW_CANDIDATE},</p>
                  <p className="mt-3 whitespace-pre-wrap text-[14px] leading-relaxed text-ink">{preview.body || "Your message"}</p>
                  <p className="mt-4 text-[14px] leading-relaxed text-ink-muted">
                    Best regards,
                    <br />
                    {user?.fullName || "You"}
                  </p>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="grid place-items-center p-12 text-[14px] text-ink-muted">No templates yet.</div>
        )}
      </div>
    </section>
  );
}
