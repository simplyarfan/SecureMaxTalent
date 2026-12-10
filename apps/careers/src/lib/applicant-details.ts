/**
 * Contact details every applicant gives, on the careers site and in Talent.
 * Talent's "Add candidate" asks for the same: phone with country code and
 * current location are required, LinkedIn is optional.
 */

import { compactPhone, isInternationalPhone } from "@/lib/phone";

export const MIN_LOCATION_LENGTH = 2;
export const MAX_LOCATION_LENGTH = 120;
export const MAX_LINKEDIN_LENGTH = 300;

export interface ApplicantDetails {
  phone: string;
  location: string;
  linkedinUrl: string | null;
}

export const DETAIL_ERRORS = {
  phone: "Enter a valid number, e.g. 5X XXX XXXX.",
  location: "Enter the city and country you live in.",
  linkedinUrl: "Enter a LinkedIn profile link, e.g. linkedin.com/in/your-name.",
} as const;

/**
 * Turns "linkedin.com/in/name" or "www.linkedin.com/in/name/" into a full https link.
 * Returns null for anything that isn't a LinkedIn address.
 */
export function normalizeLinkedInUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_LINKEDIN_LENGTH) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const host = url.hostname.toLowerCase();
    if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
    if (url.pathname === "/" || url.pathname === "") return null;
    url.protocol = "https:";
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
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

  if (!isInternationalPhone(phone)) errors.phone = DETAIL_ERRORS.phone;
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
