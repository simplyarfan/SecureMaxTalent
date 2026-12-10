"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { ChevronDown, ExternalLink, FileText, Paperclip, Plus } from "lucide-react";
import { DocumentViewer } from "@/components/DocumentViewer";
import { CachedAttachmentViewer } from "@/components/CachedAttachmentViewer";
import type { ApplicationData } from "./types";
import { calculateDuration, formatDate } from "./types";

export const MAX_FILES = 5;

type View = "cv" | "files" | "note";

interface ApplicantProfileProps {
  application: ApplicationData;
  hasResume: boolean;
  canAddFiles: boolean;
  onAddFile: () => void;
}

/** The candidate's CV, files and cover note, switched with a segmented control. */
export function ApplicantProfile({ application, hasResume, canAddFiles, onAddFile }: ApplicantProfileProps) {
  const { candidate } = application;
  const [picked, setPicked] = useState<View | null>(null);
  const [openFile, setOpenFile] = useState<string | null>(null);
  const view: View = picked ?? (hasResume ? "cv" : "files");
  const fileCount = (hasResume ? 1 : 0) + (application.attachments?.length ?? 0);

  const views: { key: View; label: string; show: boolean }[] = [
    { key: "cv", label: "CV/Resume", show: hasResume },
    { key: "files", label: `Files (${fileCount})`, show: true },
    { key: "note", label: "Their note", show: !!application.coverLetter },
  ];

  return (
    <section className="rounded-2xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div className="segmented" role="tablist" aria-label="Candidate documents">
          {views
            .filter((v) => v.show)
            .map((v) => (
              <button
                key={v.key}
                type="button"
                role="tab"
                aria-selected={view === v.key}
                onClick={() => setPicked(v.key)}
                className="segmented-item"
              >
                {v.label}
              </button>
            ))}
        </div>
      </div>

      <div className="p-5">
        {view === "cv" && hasResume && (
          <DocumentViewer
            url={candidate.resumeUrl}
            fileName={candidate.resumeFileName || undefined}
            documentId={candidate.resumeDocumentId || undefined}
            className="rounded-xl border border-line"
            height="80vh"
          />
        )}

        {view === "files" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className="text-[13.5px] text-ink-muted">
                {fileCount} of {MAX_FILES} files
              </p>
              {canAddFiles && fileCount < MAX_FILES && (
                <button type="button" onClick={onAddFile} className="btn btn-secondary btn-sm">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add file
                </button>
              )}
            </div>
            {fileCount === 0 && (
              <div className="rounded-xl border border-dashed border-line px-6 py-10 text-center">
                <Paperclip className="mx-auto h-6 w-6 text-ink-soft" aria-hidden="true" />
                <p className="mt-2 text-[14px] text-ink">No files yet</p>
                <p className="text-[13px] text-ink-muted">Add assessments, references or a signed offer.</p>
              </div>
            )}
            {hasResume && (
              <FileRow
                id="resume"
                open={openFile === "resume"}
                onToggle={setOpenFile}
                title={candidate.resumeFileName || "CV"}
                subtitle="Sent with the application"
              >
                <DocumentViewer
                  url={candidate.resumeUrl}
                  fileName={candidate.resumeFileName || undefined}
                  documentId={candidate.resumeDocumentId || undefined}
                  className="rounded-lg border border-line"
                />
              </FileRow>
            )}
            {application.attachments?.map((a) => (
              <FileRow
                key={a.id}
                id={a.id}
                open={openFile === a.id}
                onToggle={setOpenFile}
                title={a.displayName}
                subtitle={`${a.fileName} · added by your team`}
              >
                <CachedAttachmentViewer
                  attachmentId={a.id}
                  storagePath={a.storagePath}
                  fileName={a.fileName || "document"}
                  fileType={a.fileType}
                  fileUrl={a.fileUrl || ""}
                  displayName={a.displayName || a.fileName || "Attachment"}
                />
              </FileRow>
            ))}
          </div>
        )}

        {view === "note" && application.coverLetter && (
          <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink">{application.coverLetter}</p>
        )}
      </div>
    </section>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-3 text-[13px] font-semibold uppercase tracking-wide text-ink-soft">{title}</h3>
      {children}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-[14px] text-ink-muted">{children}</p>;
}

function FileRow({
  id,
  open,
  onToggle,
  title,
  subtitle,
  children,
}: {
  id: string;
  open: boolean;
  onToggle: (id: string | null) => void;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <button
        type="button"
        onClick={() => onToggle(open ? null : id)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface">
          <FileText className="h-4 w-4 text-ink-muted" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[14px] font-medium text-ink">{title}</span>
          <span className="truncate text-[12.5px] text-ink-muted">{subtitle}</span>
        </span>
        <ChevronDown className={clsx("h-4 w-4 text-ink-muted transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {/* Kept mounted while closed so the preview is ready when opened */}
      <div className={clsx("border-t border-line p-4", !open && "hidden")}>{children}</div>
    </div>
  );
}
