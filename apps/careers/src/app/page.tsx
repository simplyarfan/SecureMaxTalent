import prisma from "@/lib/db";
import type { ComponentProps } from "react";
import CareersPageClient from "./CareersPageClient";

// Revalidate every 5 minutes (ISR)
export const revalidate = 300;

type JobRow = {
  id: string;
  title: string;
  department: string;
  location: string;
  employmentType: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  description: string | null;
  createdAt: Date;
  company: {
    id: string;
    name: string;
    logoUrl: string | null;
    industry: string | null;
  };
  _count: {
    applications: number;
  };
};

export default async function CareersPage() {
  let initialJobs: CareersPageClientProps["initialJobs"] = [];
  let initialFilters: CareersPageClientProps["initialFilters"] = {
    departments: [],
    locations: [],
    employmentTypes: [],
  };

  try {
    const jobs = await prisma.job.findMany({
      where: {
        status: "ACTIVE",
        visibility: "PUBLIC",
      },
      select: {
        id: true,
        title: true,
        department: true,
        location: true,
        employmentType: true,
        salaryMin: true,
        salaryMax: true,
        salaryCurrency: true,
        description: true,
        createdAt: true,
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            industry: true,
          },
        },
        _count: {
          select: {
            applications: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const typedJobs = jobs as unknown as JobRow[];

    initialJobs = typedJobs.map((job) => ({
      id: job.id,
      title: job.title,
      department: job.department,
      location: job.location,
      employmentType: job.employmentType,
      salaryMin: job.salaryMin ?? undefined,
      salaryMax: job.salaryMax ?? undefined,
      currency: job.salaryCurrency ?? undefined,
      description: job.description ?? undefined,
      createdAt: job.createdAt.toISOString(),
      company: {
        id: job.company.id,
        name: job.company.name,
        logoUrl: job.company.logoUrl ?? undefined,
        industry: job.company.industry ?? undefined,
      },
      _count: {
        applications: job._count.applications,
      },
    }));

    initialFilters = {
      departments: Array.from(new Set(typedJobs.map((job) => job.department).filter(Boolean))),
      locations: Array.from(new Set(typedJobs.map((job) => job.location).filter(Boolean))),
      employmentTypes: Array.from(new Set(typedJobs.map((job) => job.employmentType).filter(Boolean))),
    };
  } catch (error) {
    // Silently fail - client will fetch on hydration
    console.error("SSR query failed, client will retry:", error);
  }

  return <CareersPageClient initialJobs={initialJobs} initialFilters={initialFilters} />;
}

// Type import for the props
type CareersPageClientProps = ComponentProps<typeof CareersPageClient>;
