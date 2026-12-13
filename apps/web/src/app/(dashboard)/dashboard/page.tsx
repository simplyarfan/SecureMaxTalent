"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { clsx } from "clsx";
import { Check, Plus, UserPlus, Briefcase, ArrowRight, Flag } from "lucide-react";
import { TaskCreateModal } from "@/components/modals";
import { useUser } from "@/contexts/UserContext";
import { useTasks, filterTasksByOwnership, canUserToggleTask } from "@/hooks/useTasks";
import { HomeCalendar } from "@/components/home/HomeCalendar";
import type { PipelineCounts } from "@/components/ui/PipelineBar";
import { describeDueDate } from "@/lib/shared-utils";

interface FocusItem {
  id: string;
  type: string;
  count: number;
  label: string;
  href: string;
  priority?: "high" | "medium" | "low";
  description?: string;
}

interface DashboardResponse {
  success: boolean;
  data: {
    metrics: { activeJobs: number; totalCandidates: number; newThisWeek: number };
    approvals: { offers: number; jobs: number };
    upcomingInterviews: Array<{
      id: string;
      candidateName: string;
      jobTitle: string;
      scheduledAt: string;
      duration: number;
    }>;
    pipeline: { new: number; screening: number; interview: number; offer: number; hired: number; rejected: number };
    weeklyPerformance: { interviewsScheduled: { current: number; change: number | null } };
    todaysFocus: { items?: FocusItem[] };
  };
}

interface JobSummary {
  id: string;
  title: string;
  pipeline: PipelineCounts;
}

interface JobsResponse {
  success: boolean;
  data: JobSummary[];
}

const MAX_TASKS_SHOWN = 5;
const MAX_JOBS_SHOWN = 5;
const MAX_INTERVIEWS_SHOWN = 4;

// Columns of the "Where candidates are" table, in hiring order
const STAGE_COLUMNS = [
  { key: "new", label: "New" },
  { key: "screening", label: "Screening" },
  { key: "interview", label: "Interview" },
  { key: "offer", label: "Offer" },
] as const;

// Cards share one look across the page
const card = "rounded-2xl border border-line bg-white p-6";

function greetingFor(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function activeTotal(p: PipelineCounts): number {
  return p.new + p.screening + p.interview + p.offer;
}

function SummaryCard({ label, value, sub, href }: { label: string; value: number | string; sub: string; href: string }) {
  return (
    <Link
      href={href}
      className="group flex flex-col gap-1 rounded-2xl border border-line bg-white p-5 transition-colors hover:border-ink/20"
    >
      <span className="text-[13.5px] text-ink-muted">{label}</span>
      <span className="text-[32px] font-semibold leading-tight tracking-[-0.03em] text-ink">{value}</span>
      <span className="text-[13px] text-ink-muted">{sub}</span>
    </Link>
  );
}

function SectionHeader({ title, aside }: { title: string; aside?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
      {aside}
    </div>
  );
}

export default function DashboardHome() {
  const { user } = useUser();
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const { tasks: allTasks, isLoading: tasksLoading, toggleTaskStatus, refresh: refreshTasks } = useTasks();
  const { data: dashboardData } = useSWR<DashboardResponse>("/api/dashboard", { refreshInterval: 60000 });
  const { data: jobsData } = useSWR<JobsResponse>("/api/jobs?status=ACTIVE&limit=20");

  const dashboard = dashboardData?.success ? dashboardData.data : null;

  // Date and greeting on the client only, to match the user's own clock
  const [today, setToday] = useState<{ date: string; greeting: string } | null>(null);
  useEffect(() => {
    const now = new Date();
    setToday({
      date: now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
      greeting: greetingFor(now.getHours()),
    });
  }, []);

  const { myTasks } = filterTasksByOwnership(allTasks, user?.id || "");
  const openTasks = myTasks.filter((t) => t.status !== "COMPLETED" && t.status !== "CANCELLED");
  // Flagged (important) tasks come first, so they are never pushed out of the short list
  const shownTasks = [...openTasks].sort((a, b) => Number(b.flagged) - Number(a.flagged)).slice(0, MAX_TASKS_SHOWN);

  const attention = dashboard?.todaysFocus.items ?? [];

  // Busiest open jobs first
  const jobs = useMemo(
    () =>
      (jobsData?.data ?? [])
        .filter((j) => j.pipeline)
        .sort((a, b) => activeTotal(b.pipeline) - activeTotal(a.pipeline))
        .slice(0, MAX_JOBS_SHOWN),
    [jobsData]
  );

  const nextInterview = dashboard?.upcomingInterviews[0];
  const firstName = user?.fullName?.split(" ")[0];

  return (
    <div className="flex w-full max-w-[1240px] flex-col gap-7 px-4 py-7 sm:px-8 lg:pb-12">
      {/* Greeting */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <p className="font-mono text-[12.5px] text-ink-muted">{today?.date ?? " "}</p>
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.03em] text-ink">
            {today?.greeting ?? "Hello"}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="text-[15px] text-ink-muted">
            {!dashboard
              ? " "
              : attention.length === 0
                ? "Nothing urgent today."
                : `You have ${attention.length} ${attention.length === 1 ? "thing" : "things"} that need you today.`}
          </p>
        </div>
                  <div className="flex gap-2">
            <Link
              href="/dashboard/candidates?addCandidate=true"
              className="btn btn-secondary"
            >
              <UserPlus className="h-4 w-4" /> Add candidate
            </Link>
            <Link
              href="/dashboard/jobs/new"
              className="btn btn-dark"
            >
              <Briefcase className="h-4 w-4" /> Post a job
            </Link>
          </div>
      </section>

      {/* Summary */}
      <section aria-label="Summary" className="motion-stagger grid grid-cols-2 gap-4 lg:grid-cols-4">
        {dashboard ? (
          <>
            <SummaryCard
              label="Open jobs"
              value={dashboard.metrics.activeJobs}
              sub={dashboard.approvals.jobs ? `${dashboard.approvals.jobs} waiting for approval` : "None waiting for approval"}
              href="/dashboard/jobs"
            />
            <SummaryCard
              label="Active candidates"
              value={activeTotal(dashboard.pipeline)}
              sub={`${dashboard.metrics.newThisWeek} new this week`}
              href="/dashboard/candidates"
            />
            <SummaryCard
              label="Interviews this week"
              value={dashboard.weeklyPerformance.interviewsScheduled.current}
              sub={
                nextInterview
                  ? `Next: ${new Date(nextInterview.scheduledAt).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" })}`
                  : "Nothing booked yet"
              }
              href="/dashboard/candidates?stage=INTERVIEW"
            />
            <SummaryCard
              label="Offers out"
              value={dashboard.pipeline.offer}
              sub={`${dashboard.pipeline.hired} hired so far`}
              href="/dashboard/candidates?stage=OFFER"
            />
          </>
        ) : (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-[118px] animate-pulse rounded-2xl border border-line bg-white" />
          ))
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          {/* Needs your attention */}
          <section className={card}>
            <SectionHeader
              title="Needs your attention"
              aside={dashboard && <span className="text-[13px] text-ink-muted">{attention.length} {attention.length === 1 ? "item" : "items"}</span>}
            />
            {!dashboard ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-surface" />
                ))}
              </div>
            ) : attention.length === 0 ? (
              <p className="rounded-xl bg-surface px-4 py-6 text-center text-[14px] text-ink-muted">
                You&apos;re all caught up.
              </p>
            ) : (
              <ul className="motion-stagger divide-y divide-line">
                {attention.map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} className="group flex items-center gap-3 py-3.5">
                      <span
                        aria-hidden="true"
                        className={clsx("h-2 w-2 shrink-0 rounded-full", item.priority === "high" ? "bg-primary" : "bg-[#9a9aa3]")}
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-[14.5px] font-medium text-ink">
                          {item.count} {item.label}
                        </span>
                        {item.description && <span className="text-[13px] text-ink-muted">{item.description}</span>}
                      </span>
                      <span className="flex items-center gap-1 text-[13.5px] font-medium text-ink-muted group-hover:text-ink">
                        Open <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Where people are, per job */}
          <section className={card}>
            <SectionHeader
              title="Where candidates are"
              aside={
                <Link href="/dashboard/jobs" className="text-[13.5px] font-medium text-ink-muted hover:text-ink">
                  All jobs
                </Link>
              }
            />
            <p className="-mt-2 mb-4 text-[13px] text-ink-muted">
              How many people are at each hiring step, for your busiest open jobs.
            </p>
            {!jobsData ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-11 animate-pulse rounded-lg bg-surface" />
                ))}
              </div>
            ) : jobs.length === 0 ? (
              <p className="rounded-xl bg-surface px-4 py-6 text-center text-[14px] text-ink-muted">No open jobs yet.</p>
            ) : (
              <div className="-mx-2 overflow-x-auto">
                <table className="w-full min-w-[520px] border-separate border-spacing-0 text-[14px]">
                  <thead>
                    <tr>
                      <th scope="col" className="px-2 pb-2 text-left text-[12.5px] font-medium text-ink-muted">Job</th>
                      {STAGE_COLUMNS.map((s) => (
                        <th key={s.key} scope="col" className="w-[13%] px-2 pb-2 text-center text-[12.5px] font-medium text-ink-muted">
                          {s.label}
                        </th>
                      ))}
                      <th scope="col" className="w-[11%] px-2 pb-2 text-right text-[12.5px] font-medium text-ink-muted">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.map((job) => (
                      <tr key={job.id} className="group">
                        <td className="border-t border-line px-2 py-3">
                          <Link href={`/dashboard/jobs/${job.id}`} className="block truncate font-medium text-ink group-hover:underline">
                            {job.title}
                          </Link>
                        </td>
                        {STAGE_COLUMNS.map((s) => {
                          const n = job.pipeline[s.key] || 0;
                          return (
                            <td key={s.key} className="border-t border-line px-2 py-3 text-center">
                              {n === 0 ? (
                                <span className="text-ink-muted/50" aria-label="none">–</span>
                              ) : (
                                <span
                                  className={clsx(
                                    "inline-grid h-7 min-w-7 place-items-center rounded-lg px-2 font-mono text-[13px] font-semibold",
                                    s.key === "offer" ? "bg-primary/10 text-primary-700" : "bg-black/[0.05] text-ink"
                                  )}
                                >
                                  {n}
                                </span>
                              )}
                            </td>
                          );
                        })}
                        <td className="border-t border-line px-2 py-3 text-right font-mono font-semibold text-ink">
                          {activeTotal(job.pipeline)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-6">
          {/* My tasks */}
          <section className={card}>
            <SectionHeader
              title="My tasks"
              aside={
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(true)}
                  className="inline-flex items-center gap-1 text-[13.5px] font-medium text-ink-muted hover:text-ink"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              }
            />
            {tasksLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-11 animate-pulse rounded-lg bg-surface" />
                ))}
              </div>
            ) : shownTasks.length === 0 ? (
              <p className="rounded-xl bg-surface px-4 py-6 text-center text-[14px] text-ink-muted">No open tasks.</p>
            ) : (
              <ul className="motion-stagger flex flex-col">
                {shownTasks.map((task) => {
                  const due = describeDueDate(task.dueDate);
                  const canToggle = canUserToggleTask(task, user?.id || "");
                  return (
                    <li key={task.id}>
                      <button
                        type="button"
                        disabled={!canToggle}
                        onClick={() => toggleTaskStatus(task.id, task.status)}
                        className="flex w-full items-start gap-3 rounded-lg px-1 py-2.5 text-left transition-colors hover:bg-surface disabled:cursor-default"
                        aria-label={`Mark "${task.title}" as done`}
                      >
                        <span className="mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border-[1.5px] border-[#9a9aa3] bg-white">
                          <Check className="h-3 w-3 text-transparent" />
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="flex items-center gap-1.5 text-[14px] text-ink">
                            {task.flagged && (
                              <Flag className="h-3.5 w-3.5 shrink-0 fill-primary text-primary" aria-label="Important" />
                            )}
                            <span className="min-w-0">{task.title}</span>
                          </span>
                          {due && (
                            <span className={clsx("text-[12.5px]", due.isOverdue ? "font-medium text-primary" : "text-ink-muted")}>
                              {due.isOverdue ? due.label : `Due ${due.label.toLowerCase()}`}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {openTasks.length > MAX_TASKS_SHOWN && (
              <Link href="/dashboard/tasks" className="mt-3 inline-block text-[13.5px] font-medium text-ink-muted hover:text-ink">
                See all {openTasks.length} tasks
              </Link>
            )}
          </section>

          {/* Upcoming interviews */}
          <section className={card}>
            <SectionHeader title="Upcoming interviews" />
            {!dashboard ? (
              <div className="space-y-2">
                {[0, 1].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-lg bg-surface" />
                ))}
              </div>
            ) : dashboard.upcomingInterviews.length === 0 ? (
              <p className="rounded-xl bg-surface px-4 py-6 text-center text-[14px] text-ink-muted">No interviews booked.</p>
            ) : (
              <ul className="motion-stagger flex flex-col gap-3">
                {dashboard.upcomingInterviews.slice(0, MAX_INTERVIEWS_SHOWN).map((iv) => {
                  const when = new Date(iv.scheduledAt);
                  return (
                    <li key={iv.id} className="flex items-center gap-3">
                      <div className="flex w-14 shrink-0 flex-col items-center rounded-lg bg-surface py-1.5">
                        <span className="font-mono text-[11px] uppercase text-ink-muted">
                          {when.toLocaleDateString("en-GB", { weekday: "short" })}
                        </span>
                        <span className="text-[13.5px] font-semibold text-ink">
                          {when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-[14px] font-medium text-ink">{iv.candidateName}</span>
                        <span className="truncate text-[12.5px] text-ink-muted">{iv.jobTitle}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Small month calendar: interviews and tasks due */}
          <HomeCalendar tasks={myTasks} />
        </div>
      </div>

      <TaskCreateModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        onSuccess={() => refreshTasks()}
      />
    </div>
  );
}
