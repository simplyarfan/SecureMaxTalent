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

const DAY_MS = 24 * 60 * 60 * 1000;

export interface DueDateInfo {
  label: string;
  isOverdue: boolean;
  /** Whole days from today: 0 is today, -1 yesterday, 1 tomorrow */
  daysFromToday: number;
}

/**
 * Task due dates are calendar days. The date picker sends "2026-12-10" and the
 * server stores it as midnight UTC, so read the UTC date back and compare it
 * with the user's own today. A task due today is never overdue until tomorrow.
 */
export function describeDueDate(
  dueDate: string | Date | null | undefined,
  now: Date = new Date()
): DueDateInfo | null {
  if (!dueDate) return null;
  const date = new Date(dueDate);
  if (Number.isNaN(date.getTime())) return null;

  const dueDay = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const daysFromToday = Math.round((dueDay - today) / DAY_MS);

  let label: string;
  if (daysFromToday < 0) label = `${-daysFromToday}d overdue`;
  else if (daysFromToday === 0) label = "Today";
  else if (daysFromToday === 1) label = "Tomorrow";
  else if (daysFromToday < 7) label = date.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  else label = date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

  return { label, isOverdue: daysFromToday < 0, daysFromToday };
}
