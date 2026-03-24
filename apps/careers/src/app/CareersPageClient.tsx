"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  Briefcase,
  MapPin,
  Clock,
  Building2,
  ChevronDown,
  Loader2,
  ArrowRight,
  Users,
  Banknote,
  LayoutGrid,
  Filter,
  X,
  ChevronRight,
  Zap,
  Shield,
  Globe,
} from "lucide-react";
import { clsx } from "clsx";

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

export default function CareersPageClient({ initialJobs, initialFilters }: CareersPageClientProps) {
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Build query params
  const queryParams = new URLSearchParams();
  if (department) queryParams.set("department", department);
  if (location) queryParams.set("location", location);
  if (employmentType) queryParams.set("employmentType", employmentType);

  const hasActiveFilters = department || location || employmentType;
  const needsClientFetch = hasActiveFilters || initialJobs.length === 0;

  // Use SWR when filters are active OR when server didn't provide initial data
  const { data, isLoading } = useSWR<{
    success: boolean;
    data: Job[];
    filters: FiltersData;
  }>(
    needsClientFetch ? `/api/careers/jobs?${queryParams.toString()}` : null,
    { keepPreviousData: true }
  );

  const jobs = needsClientFetch ? (data?.data || initialJobs) : initialJobs;
  const filters = data?.filters || initialFilters;
  const isFiltering = needsClientFetch && isLoading && jobs.length === 0;

  const clearFilters = () => {
    setDepartment("");
    setLocation("");
    setEmploymentType("");
  };

  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <header className="bg-white border-b border-slate-100 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link href="/" className="flex items-center">
              <img
                src="/SM_Logo.png"
                alt="SecureMax"
                className="h-10 w-auto"
              />
            </Link>

            <nav className="hidden md:flex items-center gap-8">
              <Link href="/" className="text-sm font-medium text-primary">
                Job Openings
              </Link>
              <a href="#why-join" className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors">
                Why Join Us
              </a>
              <a href="#benefits" className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors">
                Benefits
              </a>
              <Link
                href="/portal/login"
                className="px-4 py-2 bg-primary text-white text-sm font-semibold rounded-lg hover:bg-primary-hover transition-colors"
              >
                Login
              </Link>
            </nav>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative bg-slate-900 overflow-hidden">
        {/* Background Pattern */}
        <div className="absolute inset-0">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_110%)]" />
        </div>

        {/* Red accent bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-primary" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold text-white text-center">
            Build Your Career With <span className="text-primary">Industry Leaders</span>
          </h1>
        </div>
      </section>

      {/* Stats Section */}
      <section className="bg-white border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-slate-100">
            {[
              { label: "Open Positions", value: jobs.length },
              { label: "Team Members", value: "100+" },
              { label: "Countries", value: "15+" },
              { label: "Years of Excellence", value: "10+" },
            ].map((stat, idx) => (
              <div key={idx} className="py-8 text-center">
                <div className="text-3xl md:text-4xl font-bold text-slate-900">{stat.value}</div>
                <div className="text-sm text-slate-500 mt-1">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar Filters */}
          <aside className="lg:w-72 flex-shrink-0">
            <div className="bg-white rounded-xl border border-slate-200 p-6 sticky top-24">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-semibold text-slate-900">Filter Jobs</h3>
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
                <h2 className="text-2xl font-bold text-slate-900">Open Positions</h2>
                <p className="text-sm text-slate-500 mt-1">
                  {isFiltering ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Filtering positions...
                    </span>
                  ) : (
                    <>Showing <span className="font-medium text-slate-900">{jobs.length}</span> {jobs.length === 1 ? "position" : "positions"}</>
                  )}
                </p>
              </div>
            </div>

            {/* Filtering indicator */}
            {isFiltering && jobs.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 bg-slate-50 rounded-xl border border-slate-200">
                <Loader2 className="w-10 h-10 animate-spin text-primary mb-4" />
                <p className="text-slate-500">Filtering opportunities...</p>
              </div>
            )}

            {/* Empty State */}
            {!isFiltering && jobs.length === 0 && (
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-16 text-center">
                <div className="w-16 h-16 bg-white rounded-xl border border-slate-200 flex items-center justify-center mx-auto mb-6">
                  <Briefcase className="w-8 h-8 text-slate-400" />
                </div>
                <h3 className="text-xl font-bold text-slate-900 mb-2">No positions found</h3>
                <p className="text-slate-500 mb-6 max-w-md mx-auto">
                  We couldn&apos;t find any jobs matching your criteria. Try adjusting your search or filters.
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
            {jobs.length > 0 && (
              <div className="space-y-4">
                {jobs.map((job) => (
                  <Link
                    key={job.id}
                    href={`/jobs/${job.id}`}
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
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-600 text-sm rounded-md">
                              <LayoutGrid className="w-3.5 h-3.5" />
                              {job.department}
                            </span>
                          )}
                          {formatSalary(job.salaryMin, job.salaryMax, job.currency) && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700 text-sm font-medium rounded-md">
                              <Banknote className="w-3.5 h-3.5" />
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
      </main>

      {/* Why Join Us Section */}
      <section id="why-join" className="bg-slate-50 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">
              Why Join Our Team?
            </h2>
            <p className="text-lg text-slate-600 max-w-2xl mx-auto">
              We believe in creating an environment where talent thrives and innovation flourishes.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                icon: Zap,
                title: "Innovation First",
                description: "Work with cutting-edge technologies and contribute to groundbreaking solutions that shape industries.",
              },
              {
                icon: Users,
                title: "Collaborative Culture",
                description: "Join a diverse team of experts who support each other and celebrate collective success.",
              },
              {
                icon: Globe,
                title: "Global Impact",
                description: "Make a difference on a global scale. Our work touches lives across continents.",
              },
            ].map((feature, idx) => (
              <div key={idx} className="bg-white rounded-xl p-8 border border-slate-200 hover:border-primary/50 hover:shadow-lg transition-all">
                <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center mb-6">
                  <feature.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-xl font-semibold text-slate-900 mb-3">{feature.title}</h3>
                <p className="text-slate-600">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section id="benefits" className="bg-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div>
              <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-6">
                Benefits & Perks
              </h2>
              <p className="text-lg text-slate-600 mb-8">
                We take care of our team with comprehensive benefits designed to support your professional and personal life.
              </p>

              <div className="grid grid-cols-2 gap-6">
                {[
                  "Competitive Salary",
                  "Health Insurance",
                  "Remote Flexibility",
                  "Learning Budget",
                  "Paid Time Off",
                  "Career Growth",
                  "Team Events",
                  "Modern Equipment",
                ].map((benefit, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <Shield className="w-3.5 h-3.5 text-primary" />
                    </div>
                    <span className="text-slate-700">{benefit}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative">
              <div className="bg-slate-900 rounded-2xl p-8 text-white">
                <h3 className="text-2xl font-bold mb-4">Ready to Join?</h3>
                <p className="text-slate-300 mb-6">
                  Take the next step in your career journey. Browse our open positions and find the perfect role for you.
                </p>
                <Link
                  href="#"
                  onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-primary hover:bg-primary-hover text-white font-semibold rounded-lg transition-colors"
                >
                  View All Positions
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              {/* Decorative element */}
              <div className="absolute -top-4 -right-4 w-24 h-24 bg-primary/10 rounded-xl -z-10" />
              <div className="absolute -bottom-4 -left-4 w-32 h-32 bg-slate-100 rounded-xl -z-10" />
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center">
              <img
                src="/SM_Logo.png"
                alt="SecureMax"
                className="h-10 w-auto brightness-0 invert"
              />
            </div>

            <nav className="flex items-center gap-8">
              <Link href="/legal/privacy" className="text-sm text-slate-400 hover:text-white transition-colors">
                Privacy
              </Link>
              <Link href="/legal/terms" className="text-sm text-slate-400 hover:text-white transition-colors">
                Terms
              </Link>
            </nav>

            <p className="text-sm text-slate-500">
              &copy; {new Date().getFullYear()} SecureMax. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
