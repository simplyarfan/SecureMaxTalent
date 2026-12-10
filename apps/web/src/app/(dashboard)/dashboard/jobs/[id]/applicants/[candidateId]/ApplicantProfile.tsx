"use client";

import { useState } from "react";
import { Paperclip } from "lucide-react";
import { DocumentViewer } from "@/components/DocumentViewer";
import type { ApplicationData } from "./types";

export const MAX_FILES = 5;

type View = "cv" | "note";

interface ApplicantProfileProps {
  application: ApplicationData;
  hasResume: boolean;
  canAddFiles: boolean;
}

/** The candidate's CV and cover note, switched with a segmented control. Other files live in the Files card. */
export function ApplicantProfile({ application, hasResume, canAddFiles }: ApplicantProfileProps) {
  const { candidate } = application;
  const [picked, setPicked] = useState<View | null>(null);
  const view: View = picked ?? (hasResume ? "cv" : "note");

  const views: { key: View; label: string; show: boolean }[] = [
    { key: "cv", label: "CV/Resume", show: hasResume },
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

        {!hasResume && !application.coverLetter && (
          <div className="rounded-xl border border-dashed border-line px-6 py-10 text-center">
            <Paperclip className="mx-auto h-6 w-6 text-ink-soft" aria-hidden="true" />
            <p className="mt-2 text-[14px] text-ink">No CV with this application</p>
            <p className="text-[13px] text-ink-muted">
              {canAddFiles ? "Add one from the Files card on the right." : "Nothing was sent with it."}
            </p>
          </div>
        )}

        {view === "note" && application.coverLetter && (
          <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink">{application.coverLetter}</p>
        )}
      </div>
    </section>
  );
}
