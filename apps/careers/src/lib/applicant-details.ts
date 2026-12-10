/**
 * Contact details every applicant gives, on the careers site and in Talent.
 * Talent's "Add candidate" asks for the same: phone with country code and
 * current location are required, LinkedIn is optional.
 */

import { callingCodeFor, compactPhone, isInternationalPhone, phoneHint } from "@/lib/phone";

export const MIN_LOCATION_LENGTH = 2;
export const MAX_LOCATION_LENGTH = 120;
export const MAX_LINKEDIN_LENGTH = 300;

export interface ApplicantDetails {
  phone: string;
  location: string;
  linkedinUrl: string | null;
}

export const DETAIL_ERRORS = {
  location: "Enter the city and country you live in.",
  linkedinUrl: "Enter your LinkedIn profile name, the part after linkedin.com/in/.",
} as const;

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

/** Checks the three fields. Returns the cleaned values, or one message per bad field. */
export function validateApplicantDetails(input: {
  phone?: string | null;
  location?: string | null;
  linkedinUrl?: string | null;
}): { data: ApplicantDetails } | { errors: Partial<Record<keyof ApplicantDetails, string>> } {
  const errors: Partial<Record<keyof ApplicantDetails, string>> = {};
  const phone = compactPhone(input.phone || "");
  const location = (input.location || "").trim();
  const linkedinRaw = (input.linkedinUrl || "").trim();
  const linkedinUrl = linkedinRaw ? normalizeLinkedInUrl(linkedinRaw) : null;

  if (!isInternationalPhone(phone)) errors.phone = phoneHint(callingCodeFor(phone)?.code ?? "");
  if (location.length < MIN_LOCATION_LENGTH || location.length > MAX_LOCATION_LENGTH) {
    errors.location = DETAIL_ERRORS.location;
  }
  if (linkedinRaw && !linkedinUrl) errors.linkedinUrl = DETAIL_ERRORS.linkedinUrl;

  if (Object.keys(errors).length > 0) return { errors };
  return { data: { phone, location, linkedinUrl } };
}

/** Reads the three fields from an apply request's form data. */
export function readApplicantDetails(formData: FormData) {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : null;
  };
  return validateApplicantDetails({
    phone: text("phone"),
    location: text("location"),
    linkedinUrl: text("linkedinUrl"),
  });
}
