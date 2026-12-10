/**
 * Runs once when the server starts, before any route code loads.
 *
 * Environment values pasted into a hosting dashboard can pick up a trailing
 * line break. That silently breaks OAuth redirect URLs, SMTP host lookups
 * and Microsoft tenant ids, so strip surrounding whitespace from every value.
 */
export function register(): void {
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === "string" && value !== value.trim()) {
      process.env[key] = value.trim();
    }
  }
}
