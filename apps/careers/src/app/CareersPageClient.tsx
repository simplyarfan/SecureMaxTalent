"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { ArrowRight, ArrowUpRight, ChevronDown, Loader2, MapPin, Search, X } from "lucide-react";
import { clsx } from "clsx";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { companyLinks } from "@/lib/site";
import { formatEmploymentType, formatPostedAgo, formatSalary } from "@/lib/job-format";
import { HIRING_STEPS } from "@/lib/hiring-steps";

interface Job {
  id: string;
  title: string;
  department: string;
  location: string;
  employmentType: string;
  salaryMin?: number;
  salaryMax?: number;
  currency?: string;
  description?: string;
  createdAt: string;
  company: {
    id: string;
    name: string;
    logoUrl?: string;
    industry?: string;
  };
  _count: {
    applications: number;
  };
}

interface FiltersData {
  departments: string[];
  locations: string[];
  employmentTypes: string[];
}

interface CareersPageClientProps {
  initialJobs: Job[];
  initialFilters: FiltersData;
}

// Culture pillars, from the company site's Life at SecureMax page
const PILLARS = [
  { title: "Collaboration", text: "More than a concept. It's our secret to success." },
  { title: "Cooperation", text: "Not just a virtue. It's how we achieve great things together." },
  { title: "Contribution", text: "Not just a task. It's the heartbeat of our culture of innovation." },
  { title: "Community", text: "Not just a word. It's the cornerstone of a culture of support and growth." },
];

const STEPS = HIRING_STEPS;
const LATEST_ROLES_SHOWN = 3;

interface FilterSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  format?: (value: string) => string;
}

function FilterSelect({ label, value, onChange, options, format = (v) => v }: FilterSelectProps) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={clsx(
          "h-11 w-full cursor-pointer appearance-none rounded-xl border bg-white pl-4 pr-10 text-sm font-medium shadow-[0_1px_2px_rgba(11,11,15,0.04)] transition-colors focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10",
          value ? "border-ink text-ink" : "border-line text-ink-muted hover:border-[#c6c6cd]"
        )}
      >
        <option value="">{label}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {format(o)}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
    </label>
  );
}

export default function CareersPageClient({ initialJobs, initialFilters }: CareersPageClientProps) {
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [query, setQuery] = useState("");

  const queryParams = new URLSearchParams();
  if (department) queryParams.set("department", department);
  if (location) queryParams.set("location", location);
  if (employmentType) queryParams.set("employmentType", employmentType);

  const hasActiveFilters = Boolean(department || location || employmentType || query);
  const needsClientFetch = Boolean(department || location || employmentType) || initialJobs.length === 0;

  // Fetch only when filters are set, or when the server render had no data
  const { data, isLoading } = useSWR<{ success: boolean; data: Job[]; filters: FiltersData }>(
    needsClientFetch ? `/api/careers/jobs?${queryParams.toString()}` : null,
    { keepPreviousData: true }
  );
  const { data: session } = useSWR<{ success: boolean; data?: { authenticated: boolean } }>(
    "/api/portal/auth/session",
    { revalidateOnFocus: false }
  );
  const isLoggedIn = Boolean(session?.data?.authenticated);

  const fetchedJobs = needsClientFetch ? data?.data || initialJobs : initialJobs;
  const filters = data?.filters || initialFilters;
  const isFiltering = needsClientFetch && isLoading;

  // Keyword search runs in the browser over the filtered list
  const jobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return fetchedJobs;
    return fetchedJobs.filter((j) =>
      [j.title, j.department, j.location].some((field) => field?.toLowerCase().includes(q))
    );
  }, [fetchedJobs, query]);

  const totalOpen = initialJobs.length;
  const latestJobs = useMemo(
    () => [...initialJobs].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, LATEST_ROLES_SHOWN),
    [initialJobs]
  );

  const clearFilters = () => {
    setDepartment("");
    setLocation("");
    setEmploymentType("");
    setQuery("");
  };

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader isLoggedIn={isLoggedIn} />

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="bg-grid absolute inset-0 [mask-image:linear-gradient(to_bottom,#000_40%,transparent)]" aria-hidden />
          <div className="relative mx-auto grid max-w-content grid-cols-[minmax(0,1fr)] items-center gap-12 px-5 pb-16 pt-14 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:px-12 lg:pb-24 lg:pt-24">
            <div className="animate-rise">
              <p className="eyebrow mb-5 flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
                Careers · {totalOpen} open {totalOpen === 1 ? "role" : "roles"}
              </p>
              <h1 className="text-[40px] font-semibold leading-[1.04] tracking-tightest text-ink sm:text-[56px] lg:text-[68px]">
                Build what&apos;s <em className="mark">next</em>.{" "}
                <span className="text-ink-soft">Grow with the Kingdom&apos;s IT team.</span>
              </h1>
              <p className="mt-6 max-w-[54ch] text-lg leading-relaxed text-ink-muted">
                Our commitment to excellence drives everything we do. We deliver solutions that protect what
                matters most, and we build a workplace where people grow while doing it.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#roles" className="btn-accent">
                  See open roles <ArrowRight className="h-4 w-4" aria-hidden />
                </a>
                <a href={companyLinks.life} className="btn-secondary">
                  Life at SecureMax
                </a>
              </div>
            </div>

            {/* Latest roles: a quick way in, instead of a photo */}
            <aside className="relative animate-rise [animation-delay:120ms]" aria-label="Latest roles">
              <div className="rounded-3xl border border-line bg-white/80 p-2 shadow-card backdrop-blur-xl">
                <div className="flex items-center justify-between px-4 pb-2 pt-3">
                  <p className="text-sm font-semibold text-ink">Latest roles</p>
                  <span className="flex items-center gap-1.5 text-[13px] text-ink-muted">
                    <MapPin className="h-3.5 w-3.5" aria-hidden /> Riyadh, KSA
                  </span>
                </div>
                <ul className="flex flex-col gap-1">
                  {latestJobs.map((job) => (
                    <li key={job.id}>
                      <Link
                        href={`/jobs/${job.id}`}
                        className="group flex items-center gap-3 rounded-2xl px-4 py-3.5 transition-colors hover:bg-black/[0.035]"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium text-ink">{job.title}</span>
                          <span className="block truncate text-[13px] text-ink-muted">
                            {[job.department, job.location, formatEmploymentType(job.employmentType)].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-ink-soft transition-transform group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
                      </Link>
                    </li>
                  ))}
                  {latestJobs.length === 0 && (
                    <li className="px-4 py-6 text-[14px] text-ink-muted">New roles are posted here first. Check back soon.</li>
                  )}
                </ul>
                <a
                  href="#roles"
                  className="mt-1 flex items-center justify-center gap-1.5 rounded-2xl bg-black/[0.04] px-4 py-3 text-[14px] font-medium text-ink transition-colors hover:bg-black/[0.07]"
                >
                  See all {totalOpen} {totalOpen === 1 ? "role" : "roles"} <ArrowRight className="h-4 w-4" aria-hidden />
                </a>
              </div>
            </aside>
          </div>
        </section>

        {/* Facts */}
        <section className="border-y border-line bg-white">
          <dl className="mx-auto grid max-w-content grid-cols-2 px-5 sm:px-8 md:grid-cols-4 lg:px-12">
            {[
              { value: String(totalOpen), label: "Open roles right now" },
              { value: "2010", label: "Serving the Kingdom since" },
              { value: "150+", label: "Projects delivered" },
              { value: "ISO 27001", label: "Certified information security" },
            ].map((fact, i) => (
              <div
                key={fact.label}
                className={clsx("flex flex-col py-7 md:py-9", i % 2 === 1 && "pl-6 md:pl-8", i > 1 && "max-md:border-t max-md:border-line", i > 0 && "md:border-l md:border-line md:pl-8")}
              >
                <dt className="order-2 mt-1 text-sm text-ink-muted">{fact.label}</dt>
                <dd className="text-[28px] font-semibold leading-none tracking-tightest text-ink md:text-[34px]">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Roles */}
        <section id="roles" className="scroll-mt-20 bg-surface/60 py-16 lg:py-24">
          <div className="mx-auto max-w-content px-5 sm:px-8 lg:px-12">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <p className="eyebrow mb-4">Open roles</p>
                <h2 className="text-[32px] font-semibold leading-[1.06] tracking-tightest text-ink sm:text-[44px]">
                  Find your <em className="mark">place</em> on the team.
                </h2>
              </div>
              <p className="text-sm text-ink-muted" aria-live="polite">
                {isFiltering ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Updating…
                  </span>
                ) : (
                  <>
                    Showing <span className="font-semibold text-ink">{jobs.length}</span>{" "}
                    {jobs.length === 1 ? "role" : "roles"}
                  </>
                )}
              </p>
            </div>

            {/* Filters */}
            <div className="mt-8 grid gap-3 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto]">
              <label className="relative block">
                <span className="sr-only">Search roles</span>
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by title, team or city"
                  className="h-11 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm text-ink shadow-[0_1px_2px_rgba(11,11,15,0.04)] placeholder:text-ink-soft focus:border-ink/30 focus:outline-none focus:ring-2 focus:ring-ink/10"
                />
              </label>
              <FilterSelect label="All teams" value={department} onChange={setDepartment} options={filters.departments} />
              <FilterSelect label="All locations" value={location} onChange={setLocation} options={filters.locations} />
              <FilterSelect
                label="All types"
                value={employmentType}
                onChange={setEmploymentType}
                options={filters.employmentTypes}
                format={formatEmploymentType}
              />
              {hasActiveFilters && (
                <button type="button" onClick={clearFilters} className="btn-ghost h-11">
                  <X className="h-4 w-4" aria-hidden /> Clear
                </button>
              )}
            </div>

            {/* List */}
            <div className="mt-8">
              {jobs.length === 0 && !isFiltering ? (
                <div className="rounded-2xl border border-dashed border-[#c6c6cd] bg-white px-6 py-16 text-center">
                  <h3 className="text-xl font-semibold text-ink">No roles match that search</h3>
                  <p className="mx-auto mt-2 max-w-md text-ink-muted">
                    Try another team or location, or clear the filters to see every open role.
                  </p>
                  {hasActiveFilters && (
                    <button type="button" onClick={clearFilters} className="btn-primary mt-6">
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <ul className={clsx("grid gap-3 transition-opacity", isFiltering && "opacity-60")}>
                  {jobs.map((job) => {
                    const salary = formatSalary(job.salaryMin, job.salaryMax, job.currency);
                    return (
                      <li key={job.id}>
                        <Link
                          href={`/jobs/${job.id}`}
                          className="group grid items-center gap-4 rounded-2xl border border-line bg-white p-5 transition-all duration-200 ease-brand hover:border-[#c6c6cd] hover:shadow-card sm:grid-cols-[minmax(0,1fr)_auto] sm:p-6"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-eyebrow text-ink-muted">{job.department}</p>
                            <h3 className="mt-1.5 text-lg font-semibold tracking-tight text-ink transition-colors group-hover:text-primary-700 sm:text-xl">
                              {job.title}
                            </h3>
                            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-muted">
                              <span className="inline-flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5" aria-hidden /> {job.location}
                              </span>
                              <span className="rounded-lg bg-black/[0.045] px-2 py-0.5 text-[13px] text-ink">{formatEmploymentType(job.employmentType)}</span>
                              {salary && <span className="font-medium text-ink">{salary}</span>}
                              <span className="text-ink-soft">{formatPostedAgo(job.createdAt)}</span>
                            </div>
                          </div>
                          <span className="hidden h-11 w-11 items-center justify-center rounded-xl bg-black/[0.045] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] transition-all duration-200 ease-brand group-hover:bg-[rgba(13,13,17,0.94)] group-hover:text-white group-hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:inline-flex">
                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* Culture */}
        <section className="py-16 lg:py-24">
          <div className="mx-auto max-w-content px-5 sm:px-8 lg:px-12">
            <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
              <div>
                <p className="eyebrow mb-4">Our culture</p>
                <h2 className="text-[32px] font-semibold leading-[1.06] tracking-tightest text-ink sm:text-[44px]">
                  Four things you&apos;ll feel <em className="mark">from day one</em>.
                </h2>
                <div className="mt-8 overflow-hidden rounded-2xl bg-surface">
                  <img
                    src="/images/life-event-team.jpg"
                    alt="SecureMax team members with guests at an industry event"
                    width={800}
                    height={499}
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>
              </div>
              <ul className="grid content-start gap-3 sm:grid-cols-2">
                {PILLARS.map((p, i) => (
                  <li key={p.title} className="rounded-2xl border border-line bg-white p-6 lg:p-7">
                    <span className="font-mono text-eyebrow text-primary-700">0{i + 1}</span>
                    <h3 className="mt-6 text-xl font-semibold tracking-tight text-ink">{p.title}</h3>
                    <p className="mt-2 text-ink-muted">{p.text}</p>
                  </li>
                ))}
                <li className="sm:col-span-2">
                  <a
                    href={companyLinks.life}
                    className="group flex items-center justify-between rounded-2xl border border-line bg-white p-6 text-[15px] font-medium text-ink transition-colors hover:border-ink lg:p-7"
                  >
                    See life at SecureMax
                    <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Hiring process */}
        <section className="border-t border-line bg-surface/60 py-16 lg:py-24">
          <div className="mx-auto max-w-content px-5 sm:px-8 lg:px-12">
            <div className="max-w-2xl">
              <p className="eyebrow mb-4">How we hire</p>
              <h2 className="text-[32px] font-semibold leading-[1.06] tracking-tightest text-ink sm:text-[44px]">
                A clear process, <span className="text-ink-soft">start to finish.</span>
              </h2>
            </div>
            <ol className="mt-10 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative rounded-2xl border border-line bg-white p-6">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-ink font-mono text-[13px] text-white">{i + 1}</span>
                  <h3 className="mt-6 text-lg font-semibold tracking-tight text-ink">{s.title}</h3>
                  <p className="mt-2 text-[15px] text-ink-muted">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Call to action */}
        <section className="py-16 lg:py-24">
          <div className="mx-auto max-w-content px-5 sm:px-8 lg:px-12">
            <div className="relative overflow-hidden rounded-3xl bg-brand-gradient px-6 py-12 text-white sm:px-12 lg:px-16 lg:py-16">
              <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" aria-hidden />
              <div className="relative grid items-end gap-8 lg:grid-cols-[1fr_auto]">
                <div>
                  <p className="mb-4 font-mono text-eyebrow text-white/75">Candidate portal</p>
                  <h2 className="max-w-[22ch] text-[30px] font-semibold leading-[1.08] tracking-tightest sm:text-[40px]">
                    Keep track of every application in one place.
                  </h2>
                  <p className="mt-4 max-w-[52ch] text-white/80">
                    Create an account to save your profile, apply faster and see where each application stands.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link href="/portal/register" className="btn bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,1)] hover:bg-white/90">
                    Create an account <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                  <Link href="/portal/login" className="btn-glass">
                    Sign in
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
