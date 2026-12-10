"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useUser } from "@/contexts/UserContext";
import { useToast } from "@/contexts/ToastContext";
import { EMPTY_JOB, FormFooter, JobForm, toJobPayload, validateJob } from "../JobForm";
import { JdDraftCard } from "../JdDraftCard";
import type { JobFormErrors, JobFormValues } from "../JobForm";

type Action = "draft" | "approval" | "publish";

interface CreateResponse {
  success: boolean;
  data?: { id: string };
  error?: string;
}

export default function NewJobPage() {
  const router = useRouter();
  const toast = useToast();
  const { canApproveJobs } = useUser();
  const [values, setValues] = useState<JobFormValues>(EMPTY_JOB);
  const [errors, setErrors] = useState<JobFormErrors>({});
  const [saving, setSaving] = useState<Action | null>(null);

  const submit = async (action: Action) => {
    // A draft only needs a title; anything going live must be complete
    const found = action === "draft" ? (values.title.trim() ? {} : { title: "Give the job a title" }) : validateJob(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      toast.error("A few things need filling in first");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setSaving(action);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...toJobPayload(values),
          status: action === "publish" ? "ACTIVE" : "DRAFT",
          submitForApproval: action === "approval",
        }),
      });
      const body: CreateResponse = await res.json();
      if (!body.success || !body.data) throw new Error(body.error || "Couldn't create the job");
      toast.success(
        action === "publish" ? "Job published" : action === "approval" ? "Sent for approval" : "Saved as a draft"
      );
      router.push(`/dashboard/jobs/${body.data.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't create the job");
      setSaving(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[880px] px-4 pb-6 pt-7 sm:px-8">
      <Link href="/dashboard/jobs" className="inline-flex items-center gap-1.5 text-[13.5px] text-ink-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Jobs
      </Link>
      <h1 className="mt-3 text-[30px] font-semibold leading-tight tracking-[-0.03em] text-ink">New job</h1>
      <p className="mt-1 text-[14.5px] text-ink-muted">
        {canApproveJobs
          ? "Fill it in and publish it, or save it as a draft and come back later."
          : "Fill it in and send it for approval. An admin or hiring manager will publish it."}
      </p>

      <div className="mt-6 flex flex-col gap-5">
        <JdDraftCard
          onDraft={(draft) => {
            setValues(draft);
            setErrors({});
          }}
        />
        <JobForm values={values} errors={errors} onChange={setValues} />
      </div>

      <FormFooter>
        <Link href="/dashboard/jobs" className="btn btn-ghost">
          Cancel
        </Link>
        <div className="flex gap-2">
          <button type="button" onClick={() => submit("draft")} disabled={!!saving} className="btn btn-secondary">
            {saving === "draft" && <Loader2 className="h-4 w-4 animate-spin" />} Save draft
          </button>
          <button
            type="button"
            onClick={() => submit(canApproveJobs ? "publish" : "approval")}
            disabled={!!saving}
            className="btn btn-primary"
          >
            {(saving === "publish" || saving === "approval") && <Loader2 className="h-4 w-4 animate-spin" />}
            {canApproveJobs ? "Publish job" : "Send for approval"}
          </button>
        </div>
      </FormFooter>
    </div>
  );
}
