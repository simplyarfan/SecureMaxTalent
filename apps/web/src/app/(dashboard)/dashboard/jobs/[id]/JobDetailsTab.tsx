"use client";

import { ExternalLink } from "lucide-react";
import { employmentLabel, formatJobDate, formatSalary } from "./job-types";
import type { JobData } from "./job-types";

interface JobDetailsTabProps {
  job: JobData;
  /** Public careers page, when the job is live */
  careersUrl: string | null;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-6 first:border-t-0 first:pt-0">
      <h2 className="mb-3 text-[15px] font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="text-right text-sm font-medium text-ink">{value}</dd>
    </div>
  );
}

function Chips({ items, tone }: { items: string[]; tone: "strong" | "soft" }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span
          key={item}
          className={
            tone === "strong"
              ? "rounded-full bg-ink px-3 py-1 text-[13px] font-medium text-white"
              : "rounded-full border border-line bg-white px-3 py-1 text-[13px] text-ink"
          }
        >
          {item}
        </span>
      ))}
    </div>
  );
}

/** Everything about the role on one page: the ad on the left, the key facts on the right. */
export function JobDetailsTab({ job, careersUrl }: JobDetailsTabProps) {
  const salary = formatSalary(job.salaryMin, job.salaryMax);
  const requirements = job.requirements?.filter(Boolean) ?? [];
  const required = job.requiredSkills?.filter(Boolean) ?? [];
  const preferred = job.preferredSkills?.filter(Boolean) ?? [];
  const benefits = job.benefits?.filter(Boolean) ?? [];

  return (
    <div className="grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <article className="space-y-6 rounded-2xl border border-line bg-white p-6 sm:p-8">
        <Section title="About the role">
          <p className="whitespace-pre-wrap text-[15px] leading-7 text-ink/85">
            {job.description?.trim() || "No description yet. Use Edit job to add one."}
          </p>
        </Section>

        {requirements.length > 0 && (
          <Section title="What we're looking for">
            <ul className="space-y-2">
              {requirements.map((r) => (
                <li key={r} className="flex gap-3 text-[15px] leading-6 text-ink/85">
                  <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                  {r}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {(required.length > 0 || preferred.length > 0) && (
          <Section title="Skills">
            <div className="space-y-4">
              {required.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium text-ink-muted">Must have</p>
                  <Chips items={required} tone="strong" />
                </div>
              )}
              {preferred.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium text-ink-muted">Nice to have</p>
                  <Chips items={preferred} tone="soft" />
                </div>
              )}
            </div>
          </Section>
        )}

        {benefits.length > 0 && (
          <Section title="Benefits">
            <ul className="grid gap-2 sm:grid-cols-2">
              {benefits.map((b) => (
                <li key={b} className="rounded-lg bg-surface px-3 py-2 text-sm text-ink">
                  {b}
                </li>
              ))}
            </ul>
          </Section>
        )}
      </article>

      <aside className="h-fit rounded-2xl border border-line bg-white p-5 lg:sticky lg:top-24">
        <h2 className="mb-1 text-[15px] font-semibold text-ink">At a glance</h2>
        <dl className="divide-y divide-line">
          {job.department && <Fact label="Department" value={job.department} />}
          {employmentLabel(job.employmentType) && <Fact label="Type" value={employmentLabel(job.employmentType)} />}
          {job.location && <Fact label="Location" value={job.location} />}
          {salary && <Fact label="Salary" value={salary} />}
          <Fact label="Posted" value={formatJobDate(job.publishedAt || job.createdAt)} />
          {job.createdBy?.fullName && <Fact label="Owner" value={job.createdBy.fullName} />}
          <Fact label="Applicants" value={job.totalApplications ?? job.applications.length} />
        </dl>
        {careersUrl && (
          <a
            href={careersUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 flex items-center justify-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface"
          >
            View the public job page
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </aside>
    </div>
  );
}
