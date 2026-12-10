// Kept in step with apps/careers/src/lib/applicant-details.ts, so both apps store LinkedIn the same way.

const MAX_LINKEDIN_LENGTH = 300;

export const LINKEDIN_PREFIX = "https://www.linkedin.com/in/";
// LinkedIn profile names: letters, digits, dashes and underscores (accented ones arrive %-encoded)
const LINKEDIN_HANDLE = /^[A-Za-z0-9_%-]{3,100}$/;

/**
 * The profile name from whatever was typed or pasted: "omar-haddad",
 * "linkedin.com/in/omar-haddad/" or the full https link all give "omar-haddad".
 */
export function linkedInHandle(value: string | null | undefined): string {
  return (value || "")
    .trim()
    .replace(/^(https?:\/\/)?([a-z]{2,3}\.)?(www\.)?linkedin\.com\/in\//i, "")
    .split(/[/?#]/)[0];
}

/** Always https://www.linkedin.com/in/<name>, or null if the name isn't a valid LinkedIn profile name. */
export function normalizeLinkedInUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_LINKEDIN_LENGTH) return null;
  // A link to anywhere other than a LinkedIn profile is rejected outright
  if (/[./:]/.test(trimmed.split(/[?#]/)[0].replace(/\/$/, "")) && !/linkedin\.com\/in\//i.test(trimmed)) return null;
  const handle = linkedInHandle(trimmed);
  return LINKEDIN_HANDLE.test(handle) ? `${LINKEDIN_PREFIX}${handle}` : null;
}
