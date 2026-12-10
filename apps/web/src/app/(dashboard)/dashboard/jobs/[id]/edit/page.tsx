"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, MessageSquareText, Trash2 } from "lucide-react";
import { useUser } from "@/contexts/UserContext";
import { useToast } from "@/contexts/ToastContext";
import { getInitials } from "@/lib/shared-utils";
import { EMPTY_JOB, FormFooter, JobForm, toJobPayload, validateJob } from "../../JobForm";
import type { JobFormErrors, JobFormValues } from "../../JobForm";

interface JobResponse {
  success: boolean;
  data?: {
    title: string;
    description: string | null;
    location: string | null;
    employmentType: string;
    department: string | null;
    salaryMin: number | null;
    salaryMax: number | null;
    salaryCurrency: string | null;
    requirements: string[];
    requiredSkills: string[];
    preferredSkills: string[];
    benefits: string[];
    status: string;
  };
}

interface ApprovalComment {
  id: string;
  content: string;
  actionType: string;
  createdAt: string;
  user: { id: string; fullName: string };
}

interface ApprovalResponse {
  success: boolean;
  data?: { id: string; status: string; comments: ApprovalComment[] } | null;
}

interface ApiResult {
  success: boolean;
  error?: string;
}

const LOCKED_APPROVAL = ["PENDING", "REVISION_SUBMITTED"];

type Action = "save" | "submit" | "publish" | "answer";

export default function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const { canApproveJobs } = useUser();

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [status, setStatus] = useState("DRAFT");
  const [approval, setApproval] = useState<ApprovalResponse["data"]>(null);
  const [values, setValues] = useState<JobFormValues>(EMPTY_JOB);
  const [errors, setErrors] = useState<JobFormErrors>({});
  const [saving, setSaving] = useState<Action | null>(null);
  const [answer, setAnswer] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [jobRes, approvalRes] = await Promise.all([fetch(`/api/jobs/${id}`), fetch(`/api/jobs/${id}/approval`)]);
        const job: JobResponse = await jobRes.json();
        const appr: ApprovalResponse = await approvalRes.json();
        if (cancelled) return;
        if (!job.success || !job.data) {
          setNotFound(true);
          return;
        }
        const j = job.data;
        // Recruiters edit drafts only, and not while a manager is reviewing them
        const reviewing = appr.success && appr.data && LOCKED_APPROVAL.includes(appr.data.status);
        if (!canApproveJobs && (j.status !== "DRAFT" || reviewing)) {
          toast.info(reviewing ? "This job is waiting for approval, so it can't be edited right now" : "Only drafts can be edited");
          router.replace(`/dashboard/jobs/${id}`);
          return;
        }
        setStatus(j.status);
        setApproval(appr.success ? appr.data ?? null : null);
        setValues({
          title: j.title || "",
          department: j.department || "",
          employmentType: j.employmentType || "FULL_TIME",
          location: j.location || "",
          salaryCurrency: j.salaryCurrency || "SAR",
          salaryMin: j.salaryMin ? String(j.salaryMin) : "",
          salaryMax: j.salaryMax ? String(j.salaryMax) : "",
          description: j.description || "",
          requirements: j.requirements || [],
          requiredSkills: j.requiredSkills || [],
          preferredSkills: j.preferredSkills || [],
          benefits: j.benefits || [],
        });
      } catch {
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, canApproveJobs, router, toast]);

  const isDraft = status === "DRAFT";
  const infoRequested = approval?.status === "MORE_INFO_REQUESTED";
  const questions = approval?.comments?.filter((c) => c.actionType === "request_info") ?? [];

  const saveFields = async (): Promise<void> => {
    const res = await fetch(`/api/jobs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toJobPayload(values)),
    });
    const body: ApiResult = await res.json();
    if (!body.success) throw new Error(body.error || "Couldn't save the job");
  };

  const approvalAction = async (action: "submit" | "publish" | "provide_info", comment?: string) => {
    const res = await fetch(`/api/jobs/${id}/approval`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, comment }),
    });
    const body: ApiResult = await res.json();
    if (!body.success) throw new Error(body.error || "Couldn't send it");
  };

  const run = async (action: Action) => {
    const found = action === "save" && isDraft ? (values.title.trim() ? {} : { title: "Give the job a title" }) : validateJob(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      toast.error("A few things need filling in first");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setSaving(action);
    try {
      await saveFields();
      if (action === "submit") await approvalAction("submit");
      if (action === "publish") await approvalAction("publish");
      if (action === "answer") await approvalAction("provide_info", answer.trim() || "I've made the changes you asked for.");
      toast.success(
        action === "publish"
          ? "Job published"
          : action === "submit"
          ? "Sent for approval"
          : action === "answer"
          ? "Changes sent back for approval"
          : "Changes saved"
      );
      router.push(`/dashboard/jobs/${id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
      setSaving(null);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/jobs/${id}`, { method: "DELETE" });
      const body: ApiResult = await res.json();
      if (!body.success) throw new Error(body.error || "Couldn't delete the draft");
      toast.success("Draft deleted");
      router.push("/dashboard/jobs");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't delete the draft");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (loading) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <Loader2 className="h-6 w-6 animate-spin text-ink-soft" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-md px-6 py-24 text-center">
        <h1 className="text-[20px] font-semibold text-ink">We couldn&apos;t find this job</h1>
        <Link href="/dashboard/jobs" className="btn btn-secondary mt-6">
          Back to jobs
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[880px] px-4 pb-6 pt-7 sm:px-8">
      <Link href={`/dashboard/jobs/${id}`} className="inline-flex items-center gap-1.5 text-[13.5px] text-ink-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {values.title || "Job"}
      </Link>
      <div className="mt-3 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.03em] text-ink">{isDraft ? "Edit draft" : "Edit job"}</h1>
          <p className="mt-1 text-[14.5px] text-ink-muted">
            {isDraft
              ? canApproveJobs
                ? "Publish it when it's ready, or keep it as a draft."
                : "Send it for approval when it's ready."
              : "Changes show on the careers site straight away."}
          </p>
        </div>
        {isDraft && (
          <button type="button" onClick={() => setConfirmDelete(true)} className="btn btn-danger btn-sm">
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete draft
          </button>
        )}
      </div>

      {infoRequested && questions.length > 0 && (
        <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            <MessageSquareText className="h-4 w-4 text-amber-700" aria-hidden="true" /> Changes were asked for
          </h2>
          <ul className="mt-3 flex flex-col gap-3">
            {questions.map((q) => (
              <li key={q.id} className="flex gap-3 rounded-xl bg-white p-3.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface text-[11.5px] font-semibold text-ink-muted">
                  {getInitials(q.user.fullName)}
                </span>
                <div>
                  <p className="text-[13px] text-ink-muted">
                    <span className="font-medium text-ink">{q.user.fullName}</span> ·{" "}
                    {new Date(q.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap text-[14.5px] text-ink">{q.content}</p>
                </div>
              </li>
            ))}
          </ul>
          <label htmlFor="answer" className="mt-4 block text-[13.5px] font-medium text-ink">
            Your reply
          </label>
          <textarea
            id="answer"
            rows={3}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Say what you changed"
            className="mt-1.5 w-full resize-none rounded-xl border border-line bg-white p-3 text-[14px] focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10"
          />
        </section>
      )}

      <div className="mt-6">
        <JobForm values={values} errors={errors} onChange={setValues} />
      </div>

      <FormFooter>
        <Link href={`/dashboard/jobs/${id}`} className="btn btn-ghost">
          Cancel
        </Link>
        <div className="flex gap-2">
          {isDraft ? (
            <>
              <button type="button" onClick={() => run("save")} disabled={!!saving} className="btn btn-secondary">
                {saving === "save" && <Loader2 className="h-4 w-4 animate-spin" />} Save draft
              </button>
              {canApproveJobs ? (
                <button type="button" onClick={() => run("publish")} disabled={!!saving} className="btn btn-primary">
                  {saving === "publish" && <Loader2 className="h-4 w-4 animate-spin" />} Publish job
                </button>
              ) : infoRequested ? (
                <button type="button" onClick={() => run("answer")} disabled={!!saving} className="btn btn-primary">
                  {saving === "answer" && <Loader2 className="h-4 w-4 animate-spin" />} Send back for approval
                </button>
              ) : (
                <button type="button" onClick={() => run("submit")} disabled={!!saving} className="btn btn-primary">
                  {saving === "submit" && <Loader2 className="h-4 w-4 animate-spin" />} Send for approval
                </button>
              )}
            </>
          ) : (
            <button type="button" onClick={() => run("save")} disabled={!!saving} className="btn btn-primary">
              {saving === "save" && <Loader2 className="h-4 w-4 animate-spin" />} Save changes
            </button>
          )}
        </div>
      </FormFooter>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="del-title">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={() => !deleting && setConfirmDelete(false)} />
          <div className="relative w-full max-w-[400px] rounded-2xl bg-white p-6 shadow-modal">
            <h2 id="del-title" className="text-[18px] font-semibold text-ink">
              Delete this draft?
            </h2>
            <p className="mt-1.5 text-[14px] text-ink-muted">It&apos;s removed for good, along with any approval notes. This can&apos;t be undone.</p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(false)} disabled={deleting} className="btn btn-secondary">
                Keep it
              </button>
              <button type="button" onClick={remove} disabled={deleting} className="btn btn-destructive">
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />} Delete draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
