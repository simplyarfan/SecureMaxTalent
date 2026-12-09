"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { ChevronDown, ExternalLink, FileText, Paperclip, Plus } from "lucide-react";
import { DocumentViewer } from "@/components/DocumentViewer";
import { CachedAttachmentViewer } from "@/components/CachedAttachmentViewer";
import type { ApplicationData } from "./types";
import { calculateDuration, formatDate } from "./types";

export const MAX_FILES = 5;

type View = "cv" | "profile" | "files" | "note";

interface ApplicantProfileProps {
  application: ApplicationData;
  hasResume: boolean;
  canAddFiles: boolean;
  onAddFile: () => void;
}

/** The candidate's CV, parsed profile, files and cover note, switched with a segmented control. */
export function ApplicantProfile({ application, hasResume, canAddFiles, onAddFile }: ApplicantProfileProps) {
  const { candidate } = application;
  const [picked, setPicked] = useState<View | null>(null);
  const [openFile, setOpenFile] = useState<string | null>(null);
  const view: View = picked ?? (hasResume ? "cv" : "profile");
  const fileCount = (hasResume ? 1 : 0) + (application.attachments?.length ?? 0);

  const views: { key: View; label: string; show: boolean }[] = [
    { key: "cv", label: "CV", show: hasResume },
    { key: "profile", label: "Profile", show: true },
    { key: "files", label: `Files (${fileCount})`, show: true },
    { key: "note", label: "Their note", show: !!application.coverLetter },
  ];

  return (
    <section className="rounded-2xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div className="inline-flex rounded-lg bg-surface p-0.5" role="tablist" aria-label="Candidate documents">
          {views
            .filter((v) => v.show)
            .map((v) => (
              <button
                key={v.key}
                type="button"
                role="tab"
                aria-selected={view === v.key}
                onClick={() => setPicked(v.key)}
                className={clsx(
                  "h-8 rounded-md px-3 text-[13.5px] font-medium transition-colors",
                  view === v.key ? "bg-white text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]" : "text-ink-muted hover:text-ink"
                )}
              >
                {v.label}
              </button>
            ))}
        </div>
        {candidate.linkedinUrl && (
          <a
            href={candidate.linkedinUrl.startsWith("http") ? candidate.linkedinUrl : `https://${candidate.linkedinUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ink-muted hover:text-ink"
          >
            LinkedIn <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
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

        {view === "profile" && (
          <div className="flex flex-col gap-8">
            {candidate.summary && (
              <Block title="Summary">
                <p className="text-[14.5px] leading-relaxed text-ink">{candidate.summary}</p>
              </Block>
            )}
            <Block title="Experience">
              {candidate.experience?.length ? (
                <ol className="flex flex-col gap-5">
                  {candidate.experience.map((exp, i) => (
                    <li key={exp.id || `exp-${i}`} className="grid gap-1 sm:grid-cols-[160px_1fr] sm:gap-6">
                      <div className="text-[13px] text-ink-muted">
                        <p>
                          {formatDate(exp.startDate)} – {exp.isCurrent ? "Now" : formatDate(exp.endDate)}
                        </p>
                        <p className="text-ink-soft">{calculateDuration(exp.startDate, exp.endDate, exp.isCurrent)}</p>
                      </div>
                      <div>
                        <p className="text-[14.5px] font-medium text-ink">{exp.title}</p>
                        <p className="text-[14px] text-ink-muted">{exp.company}</p>
                        {exp.description && <p className="mt-1.5 text-[14px] leading-relaxed text-ink">{exp.description}</p>}
                        {exp.achievements?.length ? (
                          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[14px] text-ink marker:text-ink-soft">
                            {exp.achievements.map((a, j) => (
                              <li key={j}>{a}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <Empty>No experience listed.</Empty>
              )}
            </Block>
            <Block title="Education">
              {candidate.education?.length ? (
                <ol className="flex flex-col gap-4">
                  {candidate.education.map((edu, i) => (
                    <li key={edu.id || `edu-${i}`} className="grid gap-1 sm:grid-cols-[160px_1fr] sm:gap-6">
                      <p className="text-[13px] text-ink-muted">
                        {formatDate(edu.startDate)} – {formatDate(edu.endDate)}
                      </p>
                      <div>
                        <p className="text-[14.5px] font-medium text-ink">{edu.institution}</p>
                        <p className="text-[14px] text-ink-muted">
                          {edu.degree}
                          {edu.field && ` in ${edu.field}`}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <Empty>No education listed.</Empty>
              )}
            </Block>
            {candidate.certifications?.length ? (
              <Block title="Certifications">
                <ul className="flex flex-col gap-3">
                  {candidate.certifications.map((cert, i) => (
                    <li key={cert.id || `cert-${i}`} className="flex flex-wrap items-baseline justify-between gap-2">
                      <span>
                        <span className="text-[14.5px] font-medium text-ink">{cert.name}</span>
                        {cert.issuer && <span className="text-[14px] text-ink-muted"> · {cert.issuer}</span>}
                      </span>
                      <span className="flex items-center gap-3 text-[13px] text-ink-muted">
                        {cert.issueDate && formatDate(cert.issueDate)}
                        {cert.credentialUrl && (
                          <a href={cert.credentialUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-ink hover:underline">
                            Verify <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </Block>
            ) : null}
          </div>
        )}

        {view === "files" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className="text-[13.5px] text-ink-muted">
                {fileCount} of {MAX_FILES} files
              </p>
              {canAddFiles && fileCount < MAX_FILES && (
                <button type="button" onClick={onAddFile} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-medium text-ink hover:bg-surface">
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
