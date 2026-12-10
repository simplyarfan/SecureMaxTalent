import type { EmploymentType } from "@prisma/client";

// Saved job searches for candidates. Matching runs in the HR app when a job is published.

export const MAX_ALERTS = 5;
export const MAX_FIELD = 100;

const EMPLOYMENT_TYPES: EmploymentType[] = ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERNSHIP", "TEMPORARY"];

export interface AlertInput {
  department: string | null;
  location: string | null;
  employmentType: EmploymentType | null;
  keywords: string | null;
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, MAX_FIELD) : null;
}

export function validateAlertInput(body: unknown): { ok: true; value: AlertInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request" };
  const b = body as Record<string, unknown>;
  const rawType = text(b.employmentType);
  if (rawType && !EMPLOYMENT_TYPES.includes(rawType as EmploymentType)) return { ok: false, error: "Unknown job type" };
  const value: AlertInput = {
    department: text(b.department),
    location: text(b.location),
    employmentType: (rawType as EmploymentType | null) ?? null,
    keywords: text(b.keywords),
  };
  if (!value.department && !value.location && !value.employmentType && !value.keywords) {
    return { ok: false, error: "Pick at least one filter so the alert isn't every job" };
  }
  return { ok: true, value };
}

/** Short human label, e.g. "Data & AI · Riyadh · Full time". */
export function describeAlert(a: AlertInput): string {
  const type = a.employmentType ? a.employmentType.charAt(0) + a.employmentType.slice(1).toLowerCase().replace("_", " ") : null;
  return [a.keywords ? `"${a.keywords}"` : null, a.department, a.location, type].filter(Boolean).join(" · ");
}
