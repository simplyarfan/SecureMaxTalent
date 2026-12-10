/**
 * A stored link that's safe to put in an href: our own paths, or plain http(s)
 * links. Anything else, like javascript: or data:, becomes "#" so a link saved
 * by one person can never run script for someone else who clicks it.
 */
export function safeHref(url: string | null | undefined): string {
  if (!url) return "#";
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  return /^https?:\/\//i.test(url) ? url : "#";
}
