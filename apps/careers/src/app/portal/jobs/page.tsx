"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import {
  Building2,
  ChevronDown,
  X,
  ChevronRight,
} from "lucide-react";
import { PortalLayout } from "@/components/PortalLayout";
import { JobAlerts } from "@/components/portal/JobAlerts";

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

interface UserData {
  id: string;
  email: string;
  fullName: string;
}

const formatEmploymentType = (type: string) => {
  const types: Record<string, string> = {
    FULL_TIME: "Full-time",
    PART_TIME: "Part-time",
    CONTRACT: "Contract",
    INTERNSHIP: "Internship",
    REMOTE: "Remote",
  };
  return types[type] || type;
};

const formatSalary = (min?: number, max?: number, currency?: string) => {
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

const getRelativeTime = (date: string) => {
  const now = new Date();
  const posted = new Date(date);
  const diffDays = Math.floor((now.getTime() - posted.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return `${Math.floor(diffDays / 30)}mo ago`;
};

export default function PortalJobsClient() {
  const router = useRouter();
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");
  const [employmentType, setEmploymentType] = useState("");

  // Check if user is logged in
  const { error: userError } = useSWR<{ success: boolean; data: UserData }>(
    "/api/portal/auth/me",
    { revalidateOnFocus: false, dedupingInterval: 30000 }
  );

  // Redirect if not authenticated
  useEffect(() => {
    if (userError) {
      router.push("/portal/login");
    }
  }, [userError, router]);

  // Build query params
  const queryParams = new URLSearchParams();
  queryParams.set("excludeApplied", "true"); // Only show jobs the user hasn't applied to
  if (department) queryParams.set("department", department);
  if (location) queryParams.set("location", location);
  if (employmentType) queryParams.set("employmentType", employmentType);

  const { data, isLoading } = useSWR<{
    success: boolean;
    data: Job[];
    filters: FiltersData;
  }>(`/api/careers/jobs?${queryParams.toString()}`, {
    revalidateOnFocus: false,
    keepPreviousData: true,
  });

  const jobs = data?.data || [];
  const filters = data?.filters || { departments: [], locations: [], employmentTypes: [] };
  const hasActiveFilters = department || location || employmentType;

  const clearFilters = () => {
    setDepartment("");
    setLocation("");
    setEmploymentType("");
  };

  const selectClass =
    "h-10 w-full appearance-none rounded-[10px] border border-[#c6c6cd] bg-white pl-3.5 pr-9 text-[14px] text-ink outline-none transition-colors focus:border-ink focus:ring-2 focus:ring-ink/10 sm:w-auto sm:min-w-[180px]";

  const filterSelects: { label: string; value: string; set: (v: string) => void; all: string; options: { value: string; label: string }[] }[] = [
    { label: "Department", value: department, set: setDepartment, all: "All departments", options: filters.departments.map((d) => ({ value: d, label: d })) },
    { label: "Location", value: location, set: setLocation, all: "All locations", options: filters.locations.map((l) => ({ value: l, label: l })) },
    { label: "Employment type", value: employmentType, set: setEmploymentType, all: "All types", options: filters.employmentTypes.map((t) => ({ value: t, label: formatEmploymentType(t) })) },
  ];

  return (
    <PortalLayout>
      <div className="mx-auto w-full max-w-content px-5 py-10 sm:px-8 lg:px-12">
        <p className="eyebrow mb-3">Browse jobs</p>
        <h1 className="text-[32px] font-semibold leading-[1.05] tracking-tightest text-ink sm:text-[40px]">Open roles</h1>
        <p className="mt-2 text-[15px] text-ink-muted">
          {isLoading && !data ? "Loading roles…" : `${jobs.length} ${jobs.length === 1 ? "role" : "roles"} open right now. Your saved CV is used when you apply.`}
        </p>

        {/* Filters */}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          {filterSelects.map((f) => (
            <div key={f.label} className="relative">
              <select aria-label={f.label} value={f.value} onChange={(e) => f.set(e.target.value)} className={selectClass}>
                <option value="">{f.all}</option>
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
            </div>
          ))}
          {hasActiveFilters && (
            <button onClick={clearFilters} className="btn-ghost btn-sm">
              <X className="h-4 w-4" aria-hidden="true" />
              Clear filters
            </button>
          )}
        </div>

        <JobAlerts current={{ department, location, employmentType }} />

        <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-white">
          {isLoading && !data ? (
            <ul className="divide-y divide-line">
              {[1, 2, 3, 4].map((i) => (
                <li key={i} className="flex items-center gap-4 p-5">
                  <div className="h-11 w-11 animate-pulse rounded-xl bg-line" />
                  <div className="flex-1">
                    <div className="h-4 w-56 animate-pulse rounded bg-line" />
                    <div className="mt-2 h-3.5 w-72 animate-pulse rounded bg-line" />
                  </div>
                </li>
              ))}
            </ul>
          ) : jobs.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <h2 className="text-[18px] font-semibold text-ink">No roles match these filters</h2>
              <p className="mx-auto mt-2 max-w-md text-[15px] text-ink-muted">Try a different department or location.</p>
              {hasActiveFilters && (
                <button onClick={clearFilters} className="btn-secondary mt-6">
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {jobs.map((job) => {
                const salary = formatSalary(job.salaryMin, job.salaryMax, job.currency);
                return (
                  <li key={job.id}>
                    <Link
                      href={`/portal/jobs/${job.id}`}
                      className="group grid gap-3 p-5 transition-colors hover:bg-surface/70 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-8"
                    >
                      <div className="flex min-w-0 items-center gap-4">
                        <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
                          {job.company.logoUrl ? (
                            <img src={job.company.logoUrl} alt={job.company.name} className="h-7 w-7 object-contain" />
                          ) : (
                            <Building2 className="h-5 w-5 text-ink-soft" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-ink group-hover:underline">{job.title}</p>
                          <p className="truncate text-[13px] text-ink-muted">
                            {[job.department, job.location, job.employmentType ? formatEmploymentType(job.employmentType) : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-6 pl-[60px] md:pl-0">
                        {salary && <p className="text-[14px] font-medium text-ink">{salary}</p>}
                        <p className="w-24 text-[13px] text-ink-soft md:text-right">{getRelativeTime(job.createdAt)}</p>
                        <ChevronRight className="hidden h-4 w-4 text-ink-soft transition-transform group-hover:translate-x-0.5 group-hover:text-ink md:block" aria-hidden="true" />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </PortalLayout>
  );
}
