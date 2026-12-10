// Kept in step with apps/web/src/lib/phone.ts, so the careers site and Talent accept the same numbers.
/**
 * Country calling codes offered for phone numbers, Gulf first.
 * `digits` is how many digits a mobile number has after the country code
 * (without the local leading 0), so +966 needs exactly 9.
 */
export const COUNTRY_CALLING_CODES = [
  { code: "+966", country: "Saudi Arabia", flag: "🇸🇦", digits: [9], example: "5X XXX XXXX" },
  { code: "+971", country: "United Arab Emirates", flag: "🇦🇪", digits: [9], example: "5X XXX XXXX" },
  { code: "+974", country: "Qatar", flag: "🇶🇦", digits: [8], example: "XXXX XXXX" },
  { code: "+965", country: "Kuwait", flag: "🇰🇼", digits: [8], example: "XXXX XXXX" },
  { code: "+973", country: "Bahrain", flag: "🇧🇭", digits: [8], example: "XXXX XXXX" },
  { code: "+968", country: "Oman", flag: "🇴🇲", digits: [8], example: "XXXX XXXX" },
  { code: "+20", country: "Egypt", flag: "🇪🇬", digits: [10], example: "1X XXXX XXXX" },
  { code: "+962", country: "Jordan", flag: "🇯🇴", digits: [9], example: "7X XXX XXXX" },
  { code: "+961", country: "Lebanon", flag: "🇱🇧", digits: [7, 8], example: "XX XXX XXX" },
  { code: "+91", country: "India", flag: "🇮🇳", digits: [10], example: "XXXXX XXXXX" },
  { code: "+92", country: "Pakistan", flag: "🇵🇰", digits: [10], example: "3XX XXX XXXX" },
  { code: "+880", country: "Bangladesh", flag: "🇧🇩", digits: [10], example: "1XXX XXX XXX" },
  { code: "+63", country: "Philippines", flag: "🇵🇭", digits: [10], example: "9XX XXX XXXX" },
  { code: "+44", country: "United Kingdom", flag: "🇬🇧", digits: [10], example: "7XXX XXX XXX" },
  { code: "+1", country: "United States or Canada", flag: "🇺🇸", digits: [10], example: "XXX XXX XXXX" },
  { code: "+49", country: "Germany", flag: "🇩🇪", digits: [10, 11], example: "15X XXXX XXXX" },
  { code: "+33", country: "France", flag: "🇫🇷", digits: [9], example: "6 XX XX XX XX" },
  { code: "+61", country: "Australia", flag: "🇦🇺", digits: [9], example: "4XX XXX XXX" },
] as const;

export type CallingCode = (typeof COUNTRY_CALLING_CODES)[number];

export const DEFAULT_CALLING_CODE = "+966";

// E.164: a plus, then 8 to 15 digits in total including the country code
const INTERNATIONAL_PHONE = /^\+[1-9]\d{7,14}$/;

/** Removes spaces, dashes, dots and brackets, so "+966 57-017 1269" becomes "+966570171269". */
export function compactPhone(value: string): string {
  return value.replace(/[\s\-().]/g, "");
}

/** Joins a calling code and a local number. A number typed with its own "+" wins over the code.
 *  A leading 0 on the local number (as in 0570…) is dropped. */
export function joinPhone(callingCode: string, localNumber: string): string {
  const local = compactPhone(localNumber);
  if (local.startsWith("+")) return local;
  return `${callingCode}${local.replace(/^0+/, "")}`;
}

/** The listed country whose code starts this number, longest code first. */
export function callingCodeFor(value: string): CallingCode | undefined {
  const compact = compactPhone(value);
  return [...COUNTRY_CALLING_CODES]
    .sort((a, b) => b.code.length - a.code.length)
    .find((entry) => compact.startsWith(entry.code));
}

/** True for a full international number such as +966570171269.
 *  For a listed country the digits after the code must be that country's length (9 for Saudi Arabia). */
export function isInternationalPhone(value: string): boolean {
  const compact = compactPhone(value);
  if (!INTERNATIONAL_PHONE.test(compact)) return false;
  const country = callingCodeFor(compact);
  if (!country) return true;
  const localLength = compact.length - country.code.length;
  return (country.digits as readonly number[]).includes(localLength);
}

/** A short, country-specific message for a number that doesn't fit, e.g. "Saudi Arabia numbers have 9 digits after +966." */
export function phoneHint(callingCode: string): string {
  const country = COUNTRY_CALLING_CODES.find((entry) => entry.code === callingCode);
  if (!country) return "Enter the full number with its country code.";
  const counts = country.digits.join(" or ");
  return `${country.country} numbers have ${counts} digits after ${country.code}, e.g. ${country.example}.`;
}

/** Splits a stored number like +966570171269 into a known calling code and the rest, for editing. */
export function splitPhone(value: string | null | undefined): { callingCode: string; localNumber: string } {
  const compact = compactPhone(value || "");
  if (!compact.startsWith("+")) return { callingCode: DEFAULT_CALLING_CODE, localNumber: compact };
  const match = callingCodeFor(compact);
  return match
    ? { callingCode: match.code, localNumber: compact.slice(match.code.length) }
    : { callingCode: DEFAULT_CALLING_CODE, localNumber: compact };
}
