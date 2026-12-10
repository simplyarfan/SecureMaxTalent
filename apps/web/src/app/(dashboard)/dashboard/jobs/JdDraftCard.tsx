"use client";

import { useRef, useState } from "react";
import { clsx } from "clsx";
import { ArrowDownToLine, FilePen, FileText, Loader2, Upload, X } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import type { JobFormValues } from "./JobForm";

const MIN_JD_CHARS = 15;
const JD_FILE_ACCEPT = ".pdf,application/pdf,.docx,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain";

interface DraftResponse {
  success: boolean;
  data?: JobFormValues;
  error?: string;
}

/**
 * "Start from a JD": paste a rough JD or a couple of lines, or drop a Word file,
 * and the AI fills in the job form below for the person to check.
 */
export function JdDraftCard({ onDraft }: { onDraft: (draft: JobFormValues) => void }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const ready = !!file || text.trim().length >= MIN_JD_CHARS;

  const run = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      const body = new FormData();
      if (text.trim()) body.append("text", text.trim());
      if (file) body.append("file", file);
      const res = await fetch("/api/jobs/draft", { method: "POST", body });
      const json: DraftResponse = await res.json();
      if (!json.success || !json.data) throw new Error(json.error || "Couldn't draft the job");
      onDraft(json.data);
      setDone(true);
      toast.success("Filled in. Check it over before you save.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't draft the job");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-white p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink text-white">
          <FilePen className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-[17px] font-semibold text-ink">Start from a JD</h2>
          <p className="text-[14px] text-ink-muted">
            Paste a JD, or just a couple of lines about the role, or add the JD file. We&apos;ll fill in the rest for you to check.
          </p>
        </div>
      </div>

      <label htmlFor="jd-text" className="sr-only">
        Job description or notes
      </label>
      <textarea
        id="jd-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        placeholder="Senior security analyst, Riyadh. 5+ years in a SOC, Splunk and incident response, CISSP a plus."
        className="input h-auto min-h-[112px] resize-y py-3 leading-normal"
      />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept={JD_FILE_ACCEPT}
            className="sr-only"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
          {file ? (
            <span className="inline-flex min-w-0 items-center gap-2 rounded-lg bg-surface py-1.5 pl-2.5 pr-1 text-[13.5px] text-ink">
              <FileText className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <span className="truncate">{file.name}</span>
              <button type="button" onClick={() => setFile(null)} aria-label="Remove file" className="btn btn-ghost btn-icon btn-sm">
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-secondary btn-sm">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" /> Add a PDF or Word file
            </button>
          )}
        </div>
        <button type="button" onClick={run} disabled={!ready || busy} className={clsx("btn btn-dark", !ready && "opacity-60")}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />}
          {busy ? "Writing the job…" : done ? "Fill it in again" : "Fill in the job"}
        </button>
      </div>
    </section>
  );
}
