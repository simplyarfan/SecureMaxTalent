"use client";

import { useRef, useState } from "react";
import useSWR from "swr";
import { clsx } from "clsx";
import { AlertCircle, CheckCircle2, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { ProfileDetailsCard, type ProfileDetails } from "@/components/portal/ProfileDetailsCard";

const ACCEPTED_EXTENSIONS = ["pdf", "doc", "docx"];
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const CV_FILE_PATH = "/api/portal/my-profile/cv/file";

interface ProfileDocument {
  id: string;
  name: string;
  size: number;
  uploadedAt: string;
  url: string;
}

interface DocumentsResponse {
  success: boolean;
  data: { documents: ProfileDocument[]; hasCv: boolean; maxFiles: number };
}

interface ProfileResponse {
  success: boolean;
  data: { resumeFileName?: string | null } & ProfileDetails;
}

interface MutationResult {
  success: boolean;
  error?: string;
}

type Message = { type: "success" | "error"; text: string } | null;

/** Checks a file before it is sent; returns a message when it can't be used. */
function problemWith(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (!ACCEPTED_EXTENSIONS.includes(ext)) return "Please upload a PDF, DOC or DOCX file.";
  if (file.size > MAX_FILE_BYTES) return "Files can be up to 10 MB.";
  return null;
}

async function readResult(response: Response): Promise<MutationResult> {
  try {
    return (await response.json()) as MutationResult;
  } catch {
    return { success: false, error: `Something went wrong (${response.status}).` };
  }
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * My profile: the files the hiring team can use. A CV, plus a few more documents
 * such as certificates, a portfolio or references. Up to five files in all.
 */
export default function MyProfilePage() {
  const cvInput = useRef<HTMLInputElement>(null);
  const docInput = useRef<HTMLInputElement>(null);

  const profile = useSWR<ProfileResponse>("/api/portal/my-profile", { revalidateOnFocus: false });
  const docs = useSWR<DocumentsResponse>("/api/portal/my-profile/documents", { revalidateOnFocus: false });

  const [uploading, setUploading] = useState<"cv" | "doc" | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);

  const cvName = profile.data?.data?.resumeFileName ?? null;
  const documents = docs.data?.data.documents ?? [];
  const maxFiles = docs.data?.data.maxFiles ?? 5;
  const used = documents.length + (cvName ? 1 : 0);
  const full = used >= maxFiles;
  const loading = profile.isLoading || docs.isLoading;

  const refresh = () => Promise.all([profile.mutate(), docs.mutate()]);

  const upload = async (kind: "cv" | "doc", input: HTMLInputElement | null) => {
    const file = input?.files?.[0];
    if (!file) return;
    const problem = problemWith(file);
    if (problem) {
      setMessage({ type: "error", text: problem });
      if (input) input.value = "";
      return;
    }
    setUploading(kind);
    setMessage(null);
    try {
      const body = new FormData();
      body.append(kind === "cv" ? "cv" : "file", file);
      const res = await fetch(kind === "cv" ? "/api/portal/my-profile/cv" : "/api/portal/my-profile/documents", { method: "POST", body });
      const result = await readResult(res);
      if (!res.ok || !result.success) throw new Error(result.error || "We couldn't save this file.");
      setMessage({ type: "success", text: kind === "cv" ? "CV saved. It's sent with your applications." : `${file.name} added.` });
      await refresh();
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "We couldn't save this file." });
    } finally {
      setUploading(null);
      if (input) input.value = "";
    }
  };

  const removeCv = async () => {
    setRemoving("cv");
    setMessage(null);
    try {
      const res = await fetch("/api/portal/my-profile/cv", { method: "DELETE" });
      const result = await readResult(res);
      if (!res.ok || !result.success) throw new Error(result.error || "Couldn't remove your CV.");
      await refresh();
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "Couldn't remove your CV." });
    } finally {
      setRemoving(null);
    }
  };

  const removeDoc = async (doc: ProfileDocument) => {
    setRemoving(doc.id);
    setMessage(null);
    try {
      const res = await fetch(`/api/portal/my-profile/documents/${doc.id}`, { method: "DELETE" });
      const result = await readResult(res);
      if (!res.ok || !result.success) throw new Error(result.error || "Couldn't remove this file.");
      await docs.mutate();
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "Couldn't remove this file." });
    } finally {
      setRemoving(null);
    }
  };

  return (
    <PortalLayout>
      <div className="mx-auto w-full max-w-content px-5 py-10 sm:px-8 lg:px-12 [&>*]:max-w-3xl">
        <div className="mb-8">
          <p className="eyebrow mb-3">Profile</p>
          <h1 className="text-[32px] font-semibold leading-[1.05] tracking-tightest text-ink sm:text-[40px]">My profile</h1>
          <p className="mt-2 text-[15px] text-ink-muted">
            Your contact details, your CV and any other useful documents, like certificates, a portfolio or references. Everything here is used for your applications, so you only fill it in once.
          </p>
        </div>

        {message && (
          <div
            role={message.type === "error" ? "alert" : "status"}
            className={clsx(
              "mb-6 flex items-start gap-3 rounded-xl border p-4 text-sm",
              message.type === "success" ? "border-green-200 bg-green-50 text-green-700" : "border-red-200 bg-red-50 text-red-700"
            )}
          >
            {message.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        <input ref={cvInput} type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={() => upload("cv", cvInput.current)} />
        <input ref={docInput} type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={() => upload("doc", docInput.current)} />

        {loading ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <div key={i} className="h-[72px] animate-pulse rounded-2xl bg-line" />
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            <ProfileDetailsCard details={profile.data?.data} onSaved={() => profile.mutate()} />

            {/* CV */}
            <section className="rounded-2xl border border-line bg-white p-6">
              <div className="mb-4">
                <h2 className="text-[16px] font-semibold text-ink">CV</h2>
                <p className="mt-1 text-[13.5px] text-ink-muted">Sent with every application, exactly as you upload it. PDF, DOC or DOCX, up to 10 MB.</p>
              </div>
              {uploading === "cv" || cvName ? (
                <FileRow
                  name={uploading === "cv" ? cvInput.current?.files?.[0]?.name || "Uploading" : cvName || ""}
                  detail={uploading === "cv" ? "Uploading…" : "Your CV"}
                  busy={uploading === "cv" || removing === "cv"}
                  href={uploading === "cv" ? undefined : CV_FILE_PATH}
                  actions={
                    <>
                      <button type="button" onClick={() => cvInput.current?.click()} className="btn-secondary btn-sm">
                        Replace
                      </button>
                      <button type="button" onClick={removeCv} aria-label="Remove your CV" className="btn-ghost btn-sm">
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </>
                  }
                />
              ) : (
                <DropZone label="Upload your CV" disabled={full} onClick={() => cvInput.current?.click()} />
              )}
            </section>

            {/* Other documents */}
            <section className="rounded-2xl border border-line bg-white p-6">
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-[16px] font-semibold text-ink">Other documents</h2>
                  <p className="mt-1 text-[13.5px] text-ink-muted">Certificates, a portfolio, references or anything else that helps.</p>
                </div>
                <span className="shrink-0 rounded-full bg-black/[0.04] px-2.5 py-1 font-mono text-[12px] text-ink-muted">
                  {used} of {maxFiles}
                </span>
              </div>

              <div className="space-y-2">
                {documents.map((doc) => (
                  <FileRow
                    key={doc.id}
                    name={doc.name}
                    detail={`${formatSize(doc.size)} · added ${new Date(doc.uploadedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`}
                    busy={removing === doc.id}
                    href={doc.url}
                    actions={
                      <button type="button" onClick={() => removeDoc(doc)} aria-label={`Remove ${doc.name}`} className="btn-ghost btn-sm">
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    }
                  />
                ))}
                {uploading === "doc" && <FileRow name={docInput.current?.files?.[0]?.name || "Uploading"} detail="Uploading…" busy />}
                {full ? (
                  <p className="rounded-xl bg-black/[0.03] px-4 py-3 text-[13.5px] text-ink-muted">
                    You have {maxFiles} files, the most you can keep. Remove one to add another.
                  </p>
                ) : (
                  <DropZone label="Add a document" disabled={uploading !== null} onClick={() => docInput.current?.click()} />
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}

function DropZone({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-gray-300 px-6 py-8 text-center transition-colors hover:border-ink hover:bg-surface/60 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Upload className="h-5 w-5 text-ink-muted" aria-hidden="true" />
      <span className="text-[14px] font-medium text-ink">{label}</span>
      <span className="text-[13px] text-ink-muted">PDF, DOC or DOCX, up to 10 MB</span>
    </button>
  );
}

function FileRow({
  name,
  detail,
  busy,
  href,
  actions,
}: {
  name: string;
  detail: string;
  busy?: boolean;
  href?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className={clsx("flex flex-wrap items-center gap-4 rounded-xl border border-line p-4", busy && "opacity-60")}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-black/[0.04]">
        <FileText className="h-4 w-4 text-ink-muted" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className="block truncate text-[14px] font-medium text-ink hover:underline">
            {name}
          </a>
        ) : (
          <p className="truncate text-[14px] font-medium text-ink">{name}</p>
        )}
        <p className="text-[13px] text-ink-muted">{detail}</p>
      </div>
      {busy ? <Loader2 className="h-5 w-5 animate-spin text-ink-soft" aria-hidden="true" /> : <div className="flex items-center gap-1">{actions}</div>}
    </div>
  );
}
