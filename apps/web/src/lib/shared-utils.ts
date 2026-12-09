/**
 * Shared utility functions used across multiple components
 */

/**
 * Avatar background colors for user initials
 * Used in candidates, jobs, and modal components
 */
export const avatarColors = [
  // Darker shades so white initials meet WCAG AA contrast
  "bg-primary-700",
  "bg-indigo-600",
  "bg-amber-700",
  "bg-red-700",
  "bg-violet-600",
  "bg-pink-600",
  "bg-emerald-700",
  "bg-blue-600",
];

/**
 * Get a consistent avatar color based on an entity ID
 */
export function getAvatarColor(id: string): string {
  const index = id.charCodeAt(id.length - 1) % avatarColors.length;
  return avatarColors[index];
}

/**
 * Get initials from a full name (up to 2 characters)
 */
export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

/**
 * Only follow links that stay inside this app. Notification links are stored
 * in the database, so anything that is not a plain path ("/dashboard/...")
 * is ignored rather than opened.
 */
export function safeInternalHref(url: string | null | undefined): string | null {
  if (!url || !url.startsWith("/") || url.startsWith("//") || url.includes("\\")) return null;
  return url;
}
