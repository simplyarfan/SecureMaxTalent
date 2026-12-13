/**
 * The body of a job page: pay, place and how to apply at a glance, then the
 * description turned into fixed sections. Shared by the public job page and
 * the signed-in portal job page so both read the same.
 */
import { Banknote, Check, FileText, Gift, ListChecks, MapPin, Timer, UserCheck, Wrench } from "lucide-react";
import { parseJobDescription, type DescriptionBlock } from "@/lib/job-format";
import type { LucideIcon } from "lucide-react";

export interface JobDetail {
  id: string;
  title: string;
  department: string;
  location: string;
  employmentType: string;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  description?: string;
  requirements?: string[];
  requiredSkills?: string[];
  preferredSkills?: string[];
  benefits?: string[];
  status: string;
  createdAt: string;
  company: {
    id: string;
    name: string;
    logoUrl?: string;
    website?: string;
    industry?: string;
  };
}

export const formatEmploymentType = (type: string) => {
  const types: Record<string, string> = {
    FULL_TIME: "Full-time",
    PART_TIME: "Part-time",
    CONTRACT: "Contract",
    INTERNSHIP: "Internship",
    REMOTE: "Remote",
  };
  return types[type] || type;
};

export const formatSalary = (min?: number, max?: number, currency?: string) => {
  if (!min && !max) return null;
  const curr = currency || "SAR";
  const formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: curr,
    maximumFractionDigits: 0,
  });
  if (min && max) {
    return `${formatter.format(min)} - ${formatter.format(max)}`;
  }
  if (min) return `From ${formatter.format(min)}`;
  if (max) return `Up to ${formatter.format(max)}`;
  return null;
};

export const getTimeAgo = (date: string) => {
  const now = new Date();
  const posted = new Date(date);
  const diffDays = Math.floor((now.getTime() - posted.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) {
    const w = Math.floor(diffDays / 7);
    return `${w} ${w === 1 ? "week" : "weeks"} ago`;
  }
  const m = Math.floor(diffDays / 30);
  return `${m} ${m === 1 ? "month" : "months"} ago`;
};

interface JobSectionsProps {
  job: JobDetail;
  /** The "Applying" tile: how long applying takes and what it needs. */
  applyingTitle?: string;
  applyingHint?: string;
}

export function JobSections({
  job,
  applyingTitle = "A few minutes",
  applyingHint = "Just your CV (PDF or Word). No account needed.",
}: JobSectionsProps) {
  const salary = formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency);

  // Turn the free-text description into clear, fixed sections. Recruiters often repeat
  // perks or requirements inside the description, so matching sections are merged
  // into the structured lists instead of showing twice.
  const DO_HEADING = /(you('| wi)ll do|responsibilit|day[- ]to[- ]day|the role involves|what you do)/i;
  const NEED_HEADING = /(requirement|looking for|qualification|you have|you bring|about you|must have)/i;
  const OFFER_HEADING = /(offer|benefit|perk|what you get|why join|we give)/i;

  const intro: DescriptionBlock[] = [];
  const doItems: string[] = [];
  const extraNeeds: string[] = [];
  const extraOffers: string[] = [];
  const otherSections: { title: string; blocks: DescriptionBlock[] }[] = [];
  let bucket: "intro" | "do" | "need" | "offer" | "other" = "intro";
  for (const block of job.description ? parseJobDescription(job.description) : []) {
    if (block.kind === "heading") {
      bucket = DO_HEADING.test(block.text)
        ? "do"
        : NEED_HEADING.test(block.text)
          ? "need"
          : OFFER_HEADING.test(block.text)
            ? "offer"
            : "other";
      if (bucket === "other") otherSections.push({ title: block.text, blocks: [] });
      continue;
    }
    const items = block.kind === "list" ? block.items : [block.text];
    if (bucket === "intro") intro.push(block);
    else if (bucket === "do") doItems.push(...items);
    else if (bucket === "need") extraNeeds.push(...items);
    else if (bucket === "offer") extraOffers.push(...items);
    else otherSections[otherSections.length - 1].blocks.push(block);
  }

  // Drop exact repeats, and drop a short item when a longer one already says the same
  // thing ("Medical insurance" vs "Medical insurance for you and your family").
  const words = (text: string) => new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  const dedupe = (list: string[]) => {
    const unique = list.filter(
      (item, i) => item.trim() && list.findIndex((x) => x.trim().toLowerCase() === item.trim().toLowerCase()) === i
    );
    return unique.filter((item) => {
      const mine = words(item);
      return !unique.some((other) => {
        if (other === item || other.length <= item.length) return false;
        const theirs = words(other);
        return [...mine].every((w) => theirs.has(w));
      });
    });
  };
  const needs = dedupe([...(job.requirements ?? []), ...extraNeeds]);
  const offers = dedupe([...(job.benefits ?? []), ...extraOffers]);
  const mustSkills = job.requiredSkills ?? [];
  const niceSkills = job.preferredSkills ?? [];

  return (
    <>
      {/* At a glance: the things people want to know before reading further */}
      <section className="grid overflow-hidden rounded-2xl border border-line bg-white sm:grid-cols-3">
        <Glance icon={Banknote} label="Pay">
          {salary ? (
            <>
              <p className="text-[17px] font-semibold leading-snug tracking-[-0.01em] text-ink">{salary}</p>
              <p className="mt-1 text-[13px] text-ink-muted">Per month{offers.length > 0 ? `, plus ${offers.length} ${offers.length === 1 ? "perk" : "perks"}` : ""}</p>
            </>
          ) : (
            <>
              <p className="text-[17px] font-semibold leading-snug text-ink">Not listed</p>
              <p className="mt-1 text-[13px] text-ink-muted">{offers.length > 0 ? `${offers.length} ${offers.length === 1 ? "perk" : "perks"} listed below` : "Ask the recruiter when they reach out"}</p>
            </>
          )}
        </Glance>
        <Glance icon={MapPin} label="Where you'll work">
          <p className="text-[17px] font-semibold leading-snug tracking-[-0.01em] text-ink">{job.location || "To be confirmed"}</p>
          <p className="mt-1 text-[13px] text-ink-muted">
            {[job.employmentType && formatEmploymentType(job.employmentType), job.department && `${job.department} team`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </Glance>
        <Glance icon={Timer} label="Applying">
          <p className="text-[17px] font-semibold leading-snug tracking-[-0.01em] text-ink">{applyingTitle}</p>
          <p className="mt-1 text-[13px] text-ink-muted">{applyingHint}</p>
        </Glance>
      </section>

      {intro.length > 0 && (
        <SectionCard icon={FileText} title="About the role" hint="The short version">
          <div className="space-y-3 text-[15.5px] leading-relaxed text-ink/80">
            {intro.map((block, i) =>
              block.kind === "list" ? (
                <BulletList key={i} items={block.items} />
              ) : (
                <p key={i}>{block.kind === "heading" ? block.text : block.text}</p>
              )
            )}
          </div>
        </SectionCard>
      )}

      {doItems.length > 0 && (
        <SectionCard icon={ListChecks} title="What you'll do" hint="Your day to day in this role">
          <BulletList items={doItems} />
        </SectionCard>
      )}

      {needs.length > 0 && (
        <SectionCard icon={UserCheck} title="What we're looking for" hint="You should have most of these">
          <ul className="space-y-3">
            {needs.map((req) => (
              <li key={req} className="flex items-start gap-3 text-[15.5px] text-ink/85">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-black/[0.05]">
                  <Check className="h-3 w-3 text-ink" strokeWidth={2.25} aria-hidden="true" />
                </span>
                {req}
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {(mustSkills.length > 0 || niceSkills.length > 0) && (
        <SectionCard icon={Wrench} title="Skills and tools" hint="What you'll work with">
          {mustSkills.length > 0 && (
            <div>
              <p className="mb-2.5 text-[13px] font-medium text-ink">Needed</p>
              <div className="flex flex-wrap gap-2">
                {mustSkills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex h-9 items-center rounded-[10px] bg-black/[0.05] px-3.5 text-[14px] font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}
          {niceSkills.length > 0 && (
            <div className={mustSkills.length > 0 ? "mt-5" : ""}>
              <p className="mb-2.5 text-[13px] font-medium text-ink">A bonus, not a must</p>
              <div className="flex flex-wrap gap-2">
                {niceSkills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex h-9 items-center rounded-[10px] px-3.5 text-[14px] text-ink-muted shadow-[inset_0_0_0_1px_rgba(11,11,15,0.1)]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {offers.length > 0 && (
        <SectionCard icon={Gift} title="What you get" hint={salary ? "Alongside the salary" : "Pay and perks"}>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {offers.map((benefit) => (
              <div
                key={benefit}
                className="flex items-center gap-3 rounded-xl bg-black/[0.03] px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]"
              >
                <Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={2.25} aria-hidden="true" />
                <span className="text-[15px] text-ink">{benefit}</span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {otherSections.map((section) => (
        <SectionCard key={section.title} icon={FileText} title={section.title}>
          <div className="space-y-3 text-[15.5px] leading-relaxed text-ink/80">
            {section.blocks.map((block, i) =>
              block.kind === "list" ? <BulletList key={i} items={block.items} /> : <p key={i}>{block.kind === "heading" ? block.text : block.text}</p>
            )}
          </div>
        </SectionCard>
      ))}
    </>
  );
}

function Glance({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="border-line p-5 [&:not(:last-child)]:border-b sm:[&:not(:last-child)]:border-b-0 sm:[&:not(:last-child)]:border-r">
      <p className="mb-2.5 flex items-center gap-2 text-[12.5px] font-medium text-ink-muted">
        <Icon className="h-4 w-4" aria-hidden="true" />
        {label}
      </p>
      {children}
    </div>
  );
}

export function SectionCard({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-6 md:p-7">
      <div className="mb-5 flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-black/[0.045] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-[18px] font-semibold leading-tight tracking-[-0.015em] text-ink">{title}</h2>
          {hint && <p className="mt-0.5 text-[13px] text-ink-muted">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item} className="flex gap-3 text-[15.5px] leading-relaxed text-ink/85">
          <span className="mt-[10px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
