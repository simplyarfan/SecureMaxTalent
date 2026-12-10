const DEFAULT_RETURN = "/portal";

/**
 * Where to send someone after they sign in. Only paths on this site are allowed:
 * "//evil.com", "/\\evil.com" and full URLs would otherwise bounce people to
 * another site right after a real sign-in, which makes a convincing phishing link.
 */
export function safeReturnPath(value: string | null | undefined, fallback: string = DEFAULT_RETURN): string {
  if (!value || !value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
