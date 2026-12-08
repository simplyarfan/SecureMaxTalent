import prisma from "@/lib/db";
import type { Metadata } from "next";
import type { ComponentProps } from "react";
import JobDetailClient from "./JobDetailClient";

// Revalidate every 5 minutes (ISR)
export const revalidate = 300;

interface PageProps {
  params: Promise<{ id: string }>;
}

const EMPLOYMENT_TYPE_MAP: Record<string, string> = {
  FULL_TIME: "FULL_TIME",
  PART_TIME: "PART_TIME",
  CONTRACT: "CONTRACTOR",
  INTERNSHIP: "INTERN",
  TEMPORARY: "TEMPORARY",
};

const EMPLOYMENT_TYPE_LABEL: Record<string, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACT: "Contract",
  INTERNSHIP: "Internship",
  TEMPORARY: "Temporary",
};

async function getJob(id: string) {
  try {
    return await prisma.job.findUnique({
      where: { id },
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
        requirements: true,
        requiredSkills: true,
        preferredSkills: true,
        benefits: true,
        status: true,
        createdAt: true,
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            website: true,
            industry: true,
          },
        },
      },
    });
  } catch (error) {
    console.error("Failed to fetch job:", error);
    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const job = await getJob(id);
  const baseUrl = process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";

  if (!job || job.status === "DRAFT") {
    return {
      title: "Job Not Found",
      description: "This job posting is no longer available.",
    };
  }

  const description = job.description
    ? job.description.replace(/<[^>]*>/g, "").slice(0, 160)
    : `${EMPLOYMENT_TYPE_LABEL[job.employmentType] || "Full-time"} position at ${job.company.name}`;

  const title = `${job.title} at ${job.company.name}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      url: `${baseUrl}/jobs/${job.id}`,
      siteName: "SecureMax Careers",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function JobDetailPage({ params }: PageProps) {
  const { id } = await params;
  const job = await getJob(id);

  let initialJob: JobDetailClientProps["initialJob"] = null;

  if (job && job.status !== "DRAFT") {
    initialJob = {
      ...job,
      department: job.department || "General",
      location: job.location || "Remote",
      employmentType: job.employmentType || "FULL_TIME",
      createdAt: job.createdAt.toISOString(),
      salaryMin: job.salaryMin ?? undefined,
      salaryMax: job.salaryMax ?? undefined,
      salaryCurrency: job.salaryCurrency ?? undefined,
      description: job.description ?? undefined,
      requirements: job.requirements ?? undefined,
      requiredSkills: job.requiredSkills ?? undefined,
      preferredSkills: job.preferredSkills ?? undefined,
      benefits: job.benefits ?? undefined,
      company: {
        ...job.company,
        logoUrl: job.company.logoUrl ?? undefined,
        website: job.company.website ?? undefined,
        industry: job.company.industry ?? undefined,
      },
    };
  }

  // Build JSON-LD structured data for Google for Jobs
  const jsonLd = job && job.status !== "DRAFT" ? buildJobPostingJsonLd(job) : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
      )}
      <JobDetailClient initialJob={initialJob} />
    </>
  );
}

type JobDetailClientProps = ComponentProps<typeof JobDetailClient>;

function buildJobPostingJsonLd(job: NonNullable<Awaited<ReturnType<typeof getJob>>>) {
  const baseUrl = process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: job.description || `${job.title} position at ${job.company.name}`,
    datePosted: job.createdAt.toISOString(),
    employmentType: EMPLOYMENT_TYPE_MAP[job.employmentType] || "FULL_TIME",
    url: `${baseUrl}/jobs/${job.id}`,
    hiringOrganization: {
      "@type": "Organization",
      name: job.company.name,
      ...(job.company.website && { sameAs: job.company.website }),
      ...(job.company.logoUrl && { logo: job.company.logoUrl }),
    },
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        addressLocality: job.location || "Remote",
      },
    },
  };

  // Add salary info if available
  if (job.salaryMin || job.salaryMax) {
    jsonLd.baseSalary = {
      "@type": "MonetaryAmount",
      currency: job.salaryCurrency || "SAR",
      value: {
        "@type": "QuantitativeValue",
        ...(job.salaryMin && job.salaryMax
          ? { minValue: job.salaryMin, maxValue: job.salaryMax, unitText: "YEAR" }
          : job.salaryMin
            ? { value: job.salaryMin, unitText: "YEAR" }
            : { value: job.salaryMax, unitText: "YEAR" }),
      },
    };
  }

  // Add skills if available
  if (job.requiredSkills && job.requiredSkills.length > 0) {
    jsonLd.skills = job.requiredSkills.join(", ");
  }

  // Add industry if available
  if (job.company.industry) {
    jsonLd.industry = job.company.industry;
  }

  return jsonLd;
}
