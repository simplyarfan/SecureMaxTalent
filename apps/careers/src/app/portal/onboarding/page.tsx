"use client";

import { Suspense, useRef, useState, type ChangeEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { AlertCircle, ArrowRight, CheckCircle2, FileText, Loader2, Upload } from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_EXTENSIONS = ["pdf", "doc", "docx"];

/** Only follow same-site paths, never an absolute URL from the query string. */
function safeReturnPath(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/portal";
}

/**
 * First step after sign-up: save a CV to the profile so applying is one click.
 * The CV is stored as uploaded. Candidates don't re-type anything from it.
 */
function OnboardingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnPath = safeReturnPath(searchParams.get("returnUrl"));
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: me } = useSWR<{ success: boolean; data?: { fullName: string; resumeFileName?: string | null } }>(
    "/api/portal/my-profile"
  );
  const [savedFileName, setSavedFileName] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentCv = savedFileName || me?.data?.resumeFileName || null;
  const firstName = me?.data?.fullName?.split(" ")[0];

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!ALLOWED_EXTENSIONS.includes(ext)) return setError("Please upload a PDF, DOC or DOCX file.");
    if (file.size > MAX_FILE_SIZE) return setError("File size must be less than 10MB.");

    setError(null);
    setIsUploading(true);
    try {
      const body = new FormData();
      body.append("cv", file);
      const response = await fetch("/api/portal/my-profile/cv", { method: "POST", body });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Failed to save your CV");
      setSavedFileName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save your CV");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <PortalLayout>
      <div className="mx-auto max-w-xl px-4 py-12 sm:py-16">
        <p className="eyebrow mb-3">Welcome{firstName ? `, ${firstName}` : ""}</p>
        <h1 className="text-3xl font-semibold tracking-tightest text-ink">Add your CV</h1>
        <p className="mt-3 text-n-600">
          Save your CV once and use it for every application. The hiring team sees it exactly as you upload it.
        </p>

        <div className="card mt-8 p-6">
          {error && (
            <div role="alert" className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          )}

          {currentCv ? (
            <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-4">
              <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-green-600" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{currentCv}</p>
                <p className="text-xs text-n-500">Saved to your profile</p>
              </div>
              <button type="button" onClick={() => fileInputRef.current?.click()} className="btn btn-ghost text-sm">
                Replace
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-line bg-surface/60 p-8 text-center transition-colors hover:border-n-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              {isUploading ? (
                <Loader2 className="mb-2 h-6 w-6 animate-spin text-n-500" />
              ) : (
                <Upload className="mb-2 h-6 w-6 text-n-500" />
              )}
              <span className="text-sm font-medium text-ink">{isUploading ? "Uploading…" : "Choose your CV"}</span>
              <span className="mt-1 text-xs text-n-500">PDF, DOC or DOCX, up to 10MB</span>
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleFile}
            className="hidden"
          />
        </div>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          {!currentCv && (
            <button type="button" onClick={() => router.push(returnPath)} className="btn btn-ghost">
              Skip for now
            </button>
          )}
          <button
            type="button"
            onClick={() => router.push(returnPath)}
            disabled={isUploading || !currentCv}
            className="btn btn-primary"
          >
            {returnPath.startsWith("/jobs/") ? "Continue to the job" : "Go to my dashboard"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-8 flex items-center gap-2 text-xs text-n-500">
          <FileText className="h-3.5 w-3.5" />
          You can replace or remove your CV any time from My Profile.
        </p>
      </div>
    </PortalLayout>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense>
      <OnboardingContent />
    </Suspense>
  );
}
