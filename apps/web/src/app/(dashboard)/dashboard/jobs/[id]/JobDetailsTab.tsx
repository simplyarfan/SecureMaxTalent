"use client";

import { useState } from "react";
import { Banknote, Briefcase, Building2, CalendarDays, Check, Copy, ExternalLink, Gift, Globe, ListChecks, MapPin, Sparkles, UserRound, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { employmentLabel, formatJobDate, formatSalary } from "./job-types";
import type { JobData } from "./job-types";

interface JobDetailsTabProps {
  job: JobData;
  /** Public careers page, when the job is live */
  careersUrl: string | null;
}

const STAGES = [
  { status: "NEW", label: "New" },
  { status: "SCREENING", label: "Screening" },
  { status: "INTERVIEW", label: "Interview" },
  { status: "OFFER", label: "Offer" },
  { status: "HIRED", label: "Hired" },
] as const;

interface DescriptionBlock {
  heading: string | null;
  paragraphs: string[];
  bullets: string[];
}

const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

/**
 * Splits a free-text description into blocks. A short line followed by a
 * bullet list ("What you will do" + "- ...") becomes its own titled block.
 */
export function splitDescription(text: string): DescriptionBlock[] {
  return text
    .split(/\n\s*\n/)
    .map((chunk) => chunk.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0)
    .map((lines) => {
      const bullets = lines.filter((l) => BULLET.test(l)).map((l) => l.replace(BULLET, ""));
      const plain = lines.filter((l) => !BULLET.test(l));
      const hasHeading = bullets.length > 0 && plain.length === 1 && plain[0].length <= 60 && lines[0] === plain[0];
      return {
        heading: hasHeading ? plain[0].replace(/:$/, "") : null,
        paragraphs: hasHeading ? [] : plain,
        bullets,
      };
    });
}

function Card({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-6">
      <h2 className="mb-4 flex items-center gap-2.5 text-[15px] font-semibold text-ink">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-surface">
          <Icon className="h-4 w-4 text-ink-muted" aria-hidden="true" />
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item, i) => (
        <li key={`${item}-${i}`} className="flex gap-3 text-[14.5px] leading-6 text-ink">
          <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
          {item}
        </li>
      ))}
    </ul>
  );
}

function Fact({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <p className="flex items-center gap-1.5 text-[12.5px] text-ink-muted">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
      </p>
      <p className="mt-1.5 text-[15px] font-semibold leading-snug text-ink">
        {value}
      </p>
    </div>
  );
}

/** The job as a set of cards: key facts on top, then each part of the ad, with the hiring picture on the side. */
const COPIED_RESET_MS = 2000;

/** Where the job is published, with its address and quick actions. */
function CareersListingCard({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const displayUrl = url.replace(/^https?:\/\//, "");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_RESET_MS);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <Globe className="h-4 w-4 text-ink-muted" aria-hidden="true" /> Careers listing
        </h2>
        <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-emerald-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" /> Live
        </span>
      </div>
      <p className="mt-1 text-[13px] text-ink-muted">This role is published on the careers site and open to applicants.</p>
      <p className="mt-3 truncate rounded-lg bg-surface px-3 py-2 font-mono text-[12.5px] text-ink-muted" title={url}>
        {displayUrl}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
          View listing <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
        <button type="button" onClick={copy} className="btn btn-secondary btn-sm" aria-live="polite">
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
    </section>
  );
}

export function JobDetailsTab({ job, careersUrl }: JobDetailsTabProps) {
  const salary = formatSalary(job.salaryMin, job.salaryMax);
  const requirements = job.requirements?.filter(Boolean) ?? [];
  const required = job.requiredSkills?.filter(Boolean) ?? [];
  const preferred = job.preferredSkills?.filter(Boolean) ?? [];
  const benefits = job.benefits?.filter(Boolean) ?? [];
  const blocks = splitDescription(job.description ?? "");
  const intro = blocks.filter((b) => !b.heading);
  const titled = blocks.filter((b) => b.heading);
  const counts = STAGES.map((s) => ({ ...s, count: job.applications.filter((a) => a.status === s.status).length }));
  const closed = job.applications.filter((a) => !STAGES.some((s) => s.status === a.status)).length;
  const maxCount = Math.max(1, ...counts.map((c) => c.count));

  return (
    <div className="flex flex-col gap-6">
      {/* Key facts */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Fact icon={Building2} label="Department" value={job.department || "Not set"} />
        <Fact icon={Briefcase} label="Type" value={employmentLabel(job.employmentType) || "Not set"} />
        <Fact icon={MapPin} label="Location" value={job.location || "Not set"} />
        <Fact icon={Banknote} label="Salary" value={salary || "Not shown"} />
        <Fact icon={CalendarDays} label={job.publishedAt ? "Posted" : "Created"} value={formatJobDate(job.publishedAt || job.createdAt)} />
        <Fact icon={UserRound} label="Owner" value={job.createdBy?.fullName || "Not set"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card icon={Briefcase} title="About the role">
            {intro.length > 0 ? (
              <div className="space-y-3">
                {intro.map((b, i) => (
                  <div key={i} className="space-y-3">
                    {b.paragraphs.map((p, j) => (
                      <p key={j} className="text-[14.5px] leading-7 text-ink">
                        {p}
                      </p>
                    ))}
                    {b.bullets.length > 0 && <Bullets items={b.bullets} />}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[14.5px] text-ink-muted">No description yet. Use Edit job to add one.</p>
            )}
          </Card>

          {titled.map((b) => (
            <Card key={b.heading} icon={ListChecks} title={b.heading as string}>
              <Bullets items={b.bullets} />
            </Card>
          ))}

          {requirements.length > 0 && (
            <Card icon={ListChecks} title="What we're looking for">
              <Bullets items={requirements} />
            </Card>
          )}

          {(required.length > 0 || preferred.length > 0) && (
            <Card icon={Sparkles} title="Skills">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <p className="mb-2 text-[12.5px] font-medium text-ink-muted">Must have</p>
                  {required.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {required.map((s) => (
                        <span key={s} className="rounded-full bg-ink px-3 py-1 text-[13px] font-medium text-white">
                          {s}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[13.5px] text-ink-soft">None listed</p>
                  )}
                </div>
                <div>
                  <p className="mb-2 text-[12.5px] font-medium text-ink-muted">Nice to have</p>
                  {preferred.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {preferred.map((s) => (
                        <span key={s} className="rounded-full border border-line px-3 py-1 text-[13px] text-ink">
                          {s}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[13.5px] text-ink-soft">None listed</p>
                  )}
                </div>
              </div>
            </Card>
          )}

          {benefits.length > 0 && (
            <Card icon={Gift} title="Benefits">
              <ul className="grid gap-2 sm:grid-cols-2">
                {benefits.map((b) => (
                  <li key={b} className="rounded-xl bg-surface px-3.5 py-2.5 text-[14px] text-ink">
                    {b}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <aside className="flex h-fit flex-col gap-4 lg:sticky lg:top-24">
          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
              <Users className="h-4 w-4 text-ink-muted" aria-hidden="true" /> Applicants
              <span className="ml-auto text-[22px] font-semibold tabular-nums">{job.totalApplications ?? job.applications.length}</span>
            </h2>
            <ul className="mt-4 space-y-2.5">
              {counts.map((c) => (
                <li key={c.status} className="grid grid-cols-[76px_1fr_24px] items-center gap-2 text-[13px]">
                  <span className="text-ink-muted">{c.label}</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-surface">
                    <span
                      className={c.status === "HIRED" ? "block h-full rounded-full bg-emerald-500" : "block h-full rounded-full bg-ink"}
                      style={{ width: `${(c.count / maxCount) * 100}%` }}
                    />
                  </span>
                  <span className="text-right tabular-nums text-ink">{c.count}</span>
                </li>
              ))}
            </ul>
            {closed > 0 && <p className="mt-3 text-[12.5px] text-ink-soft">{closed} no longer moving forward</p>}
          </section>

          {careersUrl && <CareersListingCard url={careersUrl} />}
        </aside>
      </div>
    </div>
  );
}
