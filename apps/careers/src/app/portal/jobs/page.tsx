"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import {
  Briefcase,
  MapPin,
  Clock,
  Building2,
  ChevronDown,
  Loader2,
  DollarSign,
  Filter,
  X,
  ChevronRight,
  Search,
} from "lucide-react";
import { clsx } from "clsx";
import { PortalLayout } from "@/components/PortalLayout";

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
  const [showMobileFilters, setShowMobileFilters] = useState(false);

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

  return (
    <PortalLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Briefcase className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Browse Open Positions</h1>
              <p className="text-slate-600">Find your next opportunity</p>
            </div>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar Filters */}
          <aside className="lg:w-72 flex-shrink-0">
            <div className="bg-white rounded-xl border border-slate-200 p-6 sticky top-24">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                  <Filter className="w-4 h-4" />
                  Filter Jobs
                </h3>
                {hasActiveFilters && (
                  <button
                    onClick={clearFilters}
                    className="text-sm text-primary hover:text-primary-hover font-medium"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {/* Mobile filter toggle */}
              <button
                onClick={() => setShowMobileFilters(!showMobileFilters)}
                className="lg:hidden w-full flex items-center justify-between p-3 bg-slate-50 rounded-lg mb-4"
              >
                <span className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <Filter className="w-4 h-4" />
                  Filters
                  {hasActiveFilters && (
                    <span className="px-2 py-0.5 bg-primary text-white text-xs rounded-full">
                      {[department, location, employmentType].filter(Boolean).length}
                    </span>
                  )}
                </span>
                <ChevronDown className={clsx("w-4 h-4 text-slate-400 transition-transform", showMobileFilters && "rotate-180")} />
              </button>

              <div className={clsx("space-y-6", !showMobileFilters && "hidden lg:block")}>
                {/* Department Filter */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Department
                  </label>
                  <div className="relative">
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full h-11 pl-4 pr-10 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 focus:border-primary focus:ring-1 focus:ring-primary appearance-none cursor-pointer"
                    >
                      <option value="">All Departments</option>
                      {filters.departments.map((dept) => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  </div>
                </div>

                {/* Location Filter */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Location
                  </label>
                  <div className="relative">
                    <select
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full h-11 pl-4 pr-10 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 focus:border-primary focus:ring-1 focus:ring-primary appearance-none cursor-pointer"
                    >
                      <option value="">All Locations</option>
                      {filters.locations.map((loc) => (
                        <option key={loc} value={loc}>{loc}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  </div>
                </div>

                {/* Employment Type Filter */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Employment Type
                  </label>
                  <div className="relative">
                    <select
                      value={employmentType}
                      onChange={(e) => setEmploymentType(e.target.value)}
                      className="w-full h-11 pl-4 pr-10 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 focus:border-primary focus:ring-1 focus:ring-primary appearance-none cursor-pointer"
                    >
                      <option value="">All Types</option>
                      {filters.employmentTypes.map((type) => (
                        <option key={type} value={type}>{formatEmploymentType(type)}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Job Listings */}
          <div className="flex-1">
            {/* Results Header */}
            <div className="flex items-center justify-between mb-6">
              <div>
                <p className="text-sm text-slate-500">
                  {isLoading && !data ? (
                    <span className="h-4 w-32 bg-slate-200 rounded animate-pulse inline-block" />
                  ) : (
                    <>Showing <span className="font-medium text-slate-900">{jobs.length}</span> {jobs.length === 1 ? "position" : "positions"}</>
                  )}
                </p>
              </div>
            </div>

            {/* Loading State - Skeleton (only show when no cached data) */}
            {isLoading && !data && (
              <div className="space-y-4">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="bg-white rounded-xl border border-slate-200 p-6">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-lg bg-slate-200 animate-pulse flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="h-5 w-48 bg-slate-200 rounded animate-pulse" />
                        <div className="h-4 w-32 bg-slate-200 rounded mt-2 animate-pulse" />
                        <div className="flex flex-wrap gap-2 mt-4">
                          <div className="h-8 w-28 bg-slate-200 rounded-md animate-pulse" />
                          <div className="h-8 w-24 bg-slate-200 rounded-md animate-pulse" />
                          <div className="h-8 w-20 bg-slate-200 rounded-md animate-pulse" />
                        </div>
                      </div>
                      <div className="hidden sm:block w-10 h-10 rounded-lg bg-slate-200 animate-pulse flex-shrink-0" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Empty State */}
            {!isLoading && jobs.length === 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-16 text-center">
                <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Search className="w-8 h-8 text-slate-400" />
                </div>
                <h3 className="text-xl font-bold text-slate-900 mb-2">No positions found</h3>
                <p className="text-slate-500 mb-6 max-w-md mx-auto">
                  We couldn&apos;t find any jobs matching your criteria. Try adjusting your filters.
                </p>
                {hasActiveFilters && (
                  <button
                    onClick={clearFilters}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors"
                  >
                    <X className="w-4 h-4" />
                    Clear all filters
                  </button>
                )}
              </div>
            )}

            {/* Job Cards */}
            {!isLoading && jobs.length > 0 && (
              <div className="space-y-4">
                {jobs.map((job) => (
                  <Link
                    key={job.id}
                    href={`/portal/jobs/${job.id}`}
                    className="group block bg-white rounded-xl border border-slate-200 p-6 hover:border-primary hover:shadow-lg hover:shadow-primary/5 transition-all duration-200"
                  >
                    <div className="flex items-start gap-4">
                      {/* Company Logo */}
                      <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0 group-hover:bg-primary/5 transition-colors">
                        {job.company.logoUrl ? (
                          <img
                            src={job.company.logoUrl}
                            alt={job.company.name}
                            className="w-10 h-10 rounded-lg object-contain"
                          />
                        ) : (
                          <Building2 className="w-6 h-6 text-slate-400" />
                        )}
                      </div>

                      {/* Job Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <h3 className="text-lg font-semibold text-slate-900 group-hover:text-primary transition-colors">
                              {job.title}
                            </h3>
                            <p className="text-sm text-slate-500 mt-0.5">{job.company.name}</p>
                          </div>
                          <span className="hidden sm:flex items-center gap-1 text-xs text-slate-400 flex-shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            {getRelativeTime(job.createdAt)}
                          </span>
                        </div>

                        {/* Tags */}
                        <div className="flex flex-wrap items-center gap-2 mt-4">
                          {job.location && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-600 text-sm rounded-md">
                              <MapPin className="w-3.5 h-3.5" />
                              {job.location}
                            </span>
                          )}
                          {job.employmentType && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary/5 text-primary text-sm font-medium rounded-md">
                              <Briefcase className="w-3.5 h-3.5" />
                              {formatEmploymentType(job.employmentType)}
                            </span>
                          )}
                          {job.department && (
                            <span className="px-3 py-1.5 bg-slate-100 text-slate-600 text-sm rounded-md">
                              {job.department}
                            </span>
                          )}
                          {formatSalary(job.salaryMin, job.salaryMax, job.currency) && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700 text-sm font-medium rounded-md">
                              <DollarSign className="w-3.5 h-3.5" />
                              {formatSalary(job.salaryMin, job.salaryMax, job.currency)}
                            </span>
                          )}
                        </div>

                        {/* Mobile timestamp */}
                        <div className="flex sm:hidden items-center gap-1.5 mt-3 text-xs text-slate-400">
                          <Clock className="w-3.5 h-3.5" />
                          Posted {getRelativeTime(job.createdAt)}
                        </div>
                      </div>

                      {/* Arrow */}
                      <div className="hidden sm:flex items-center justify-center w-10 h-10 rounded-lg bg-slate-100 group-hover:bg-primary text-slate-400 group-hover:text-white transition-all flex-shrink-0">
                        <ChevronRight className="w-5 h-5" />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </PortalLayout>
  );
}
