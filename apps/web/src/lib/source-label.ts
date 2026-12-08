/**
 * Human-readable labels for application and candidate sources.
 * Sources are stored as enum-style codes (DIRECT, DIRECT_APPLY, RECRUITER, ...).
 */
const SOURCE_LABELS: Record<string, string> = {
  DIRECT: "Direct apply",
  DIRECT_APPLY: "Direct apply",
  CAREER_PAGE: "Direct apply",
  CAREERS_PORTAL: "Careers portal",
  GUEST: "Guest application",
  RECRUITER: "Added by recruiter",
  REFERRAL: "Referral",
  LINKEDIN: "LinkedIn",
  INDEED: "Indeed",
  JOB_BOARD: "Job board",
};

export function formatSource(source?: string | null): string {
  if (!source) return "Direct apply";
  const key = source.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (SOURCE_LABELS[key]) return SOURCE_LABELS[key];
  // Unknown code: "SOME_SOURCE" -> "Some source"
  const words = key.toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
