"use client";

import Link from "next/link";
import useSWR from "swr";
import { clsx } from "clsx";
import { CalendarDays, Video } from "lucide-react";

interface JobInterview {
  id: string;
  type: string;
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
  scheduledAt: string;
  durationMinutes: number;
  meetingUrl: string | null;
  location: string | null;
  interviewerName: string | null;
  candidateName: string;
  profilePath: string;
}

const TYPE_LABELS: Record<string, string> = {
  PHONE_SCREEN: "Phone screen",
  VIDEO: "Video call",
  ONSITE: "On site",
  TECHNICAL: "Technical",
  CULTURE_FIT: "Culture fit",
  FINAL: "Final round",
};

const STATUS_STYLES: Record<JobInterview["status"], { label: string; className: string }> = {
  SCHEDULED: { label: "Scheduled", className: "bg-surface text-ink" },
  COMPLETED: { label: "Done", className: "bg-emerald-50 text-emerald-700" },
  CANCELLED: { label: "Cancelled", className: "bg-surface text-ink-muted line-through" },
  NO_SHOW: { label: "No show", className: "bg-amber-50 text-amber-800" },
};

function Row({ iv }: { iv: JobInterview }) {
  const when = new Date(iv.scheduledAt);
  const status = STATUS_STYLES[iv.status];
  return (
    <li className="flex flex-wrap items-center gap-4 border-b border-line px-5 py-4 last:border-b-0">
      <div className="grid w-14 shrink-0 place-items-center rounded-lg bg-surface py-1.5 text-center">
        <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
          {when.toLocaleDateString("en-GB", { month: "short" })}
        </span>
        <span className="text-lg font-semibold leading-none text-ink">{when.getDate()}</span>
      </div>
      <div className="min-w-0 flex-1">
        <Link href={iv.profilePath} className="font-medium text-ink hover:underline">
          {iv.candidateName}
        </Link>
        <p className="text-sm text-ink-muted">
          {when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} · {iv.durationMinutes} min ·{" "}
          {TYPE_LABELS[iv.type] ?? iv.type}
          {iv.interviewerName ? ` with ${iv.interviewerName}` : ""}
        </p>
      </div>
      <span className={clsx("rounded-full px-2.5 py-0.5 text-xs font-medium", status.className)}>{status.label}</span>
      {iv.meetingUrl && iv.status === "SCHEDULED" && (
        <a
          href={iv.meetingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface"
        >
          <Video className="h-4 w-4" />
          Join
        </a>
      )}
    </li>
  );
}

/** Upcoming interviews first, then past ones. Scheduling happens from a candidate's page. */
export function JobInterviewsTab({ jobId }: { jobId: string }) {
  const { data, isLoading } = useSWR<{ success: boolean; data: JobInterview[] }>(`/api/jobs/${jobId}/interviews`);
  const all = data?.success ? data.data : [];
  const now = Date.now();
  const upcoming = all.filter((iv) => new Date(iv.scheduledAt).getTime() >= now && iv.status === "SCHEDULED");
  const past = all.filter((iv) => !upcoming.includes(iv)).reverse();

  if (isLoading && !data) {
    return <div className="h-40 max-w-4xl animate-pulse rounded-2xl bg-white" />;
  }

  if (all.length === 0) {
    return (
      <div className="max-w-4xl rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
        <CalendarDays className="mx-auto h-8 w-8 text-ink-soft" />
        <p className="mt-3 font-medium text-ink">No interviews yet</p>
        <p className="mt-1 text-sm text-ink-muted">
          Open a candidate from the pipeline and choose Schedule interview.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6">
      {upcoming.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-medium text-ink-muted">Coming up</h2>
          <ul className="overflow-hidden rounded-2xl border border-line bg-white">
            {upcoming.map((iv) => (
              <Row key={iv.id} iv={iv} />
            ))}
          </ul>
        </section>
      )}
      {past.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-medium text-ink-muted">Earlier</h2>
          <ul className="overflow-hidden rounded-2xl border border-line bg-white">
            {past.map((iv) => (
              <Row key={iv.id} iv={iv} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
