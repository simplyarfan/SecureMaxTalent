// Shapes returned by GET /api/jobs/[id], shared by the job page and its tabs

export interface JobCandidate {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  avatarUrl?: string;
  currentTitle?: string;
  currentCompany?: string;
}

export interface JobApplication {
  id: string;
  status: string;
  source?: string;
  createdAt: string;
  updatedAt?: string;
  candidate: JobCandidate;
  isGuest?: boolean;
  isRegistered?: boolean;
  aiMatchScore?: { overallScore: number; overallLabel: string } | null;
}

export interface JobData {
  id: string;
  title: string;
  description?: string;
  location?: string;
  employmentType?: string;
  salaryMin?: number;
  salaryMax?: number;
  requirements?: string[];
  requiredSkills?: string[];
  preferredSkills?: string[];
  benefits?: string[];
  department?: string;
  status: string;
  visibility?: string;
  createdAt: string;
  publishedAt?: string;
  closedAt?: string;
  createdBy?: { id: string; fullName: string; avatarUrl?: string };
  applications: JobApplication[];
  totalApplications: number;
}

export function formatSalary(min?: number, max?: number): string | null {
  if (!min && !max) return null;
  const f = new Intl.NumberFormat("en-US", { style: "currency", currency: "SAR", maximumFractionDigits: 0 });
  if (min && max) return `${f.format(min)} – ${f.format(max)}`;
  return min ? `From ${f.format(min)}` : `Up to ${f.format(max as number)}`;
}

export function formatJobDate(value: string): string {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const EMPLOYMENT_LABELS: Record<string, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACT: "Contract",
  INTERNSHIP: "Internship",
  TEMPORARY: "Temporary",
};

export function employmentLabel(value?: string): string | null {
  if (!value) return null;
  return EMPLOYMENT_LABELS[value] ?? value.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}
