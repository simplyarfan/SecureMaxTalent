/** Country calling codes offered when adding a candidate, Gulf first. */
export const COUNTRY_CALLING_CODES = [
  { code: "+966", country: "Saudi Arabia", flag: "🇸🇦" },
  { code: "+971", country: "United Arab Emirates", flag: "🇦🇪" },
  { code: "+974", country: "Qatar", flag: "🇶🇦" },
  { code: "+965", country: "Kuwait", flag: "🇰🇼" },
  { code: "+973", country: "Bahrain", flag: "🇧🇭" },
  { code: "+968", country: "Oman", flag: "🇴🇲" },
  { code: "+20", country: "Egypt", flag: "🇪🇬" },
  { code: "+962", country: "Jordan", flag: "🇯🇴" },
  { code: "+961", country: "Lebanon", flag: "🇱🇧" },
  { code: "+91", country: "India", flag: "🇮🇳" },
  { code: "+92", country: "Pakistan", flag: "🇵🇰" },
  { code: "+880", country: "Bangladesh", flag: "🇧🇩" },
  { code: "+63", country: "Philippines", flag: "🇵🇭" },
  { code: "+44", country: "United Kingdom", flag: "🇬🇧" },
  { code: "+1", country: "United States or Canada", flag: "🇺🇸" },
  { code: "+49", country: "Germany", flag: "🇩🇪" },
  { code: "+33", country: "France", flag: "🇫🇷" },
  { code: "+61", country: "Australia", flag: "🇦🇺" },
] as const;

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

/** True for a full international number such as +966570171269. */
export function isInternationalPhone(value: string): boolean {
  return INTERNATIONAL_PHONE.test(compactPhone(value));
}
