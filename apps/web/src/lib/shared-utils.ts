/**
 * Shared utility functions used across multiple components
 */

/**
 * Avatar background colors for user initials
 * Used in candidates, jobs, and modal components
 */
export const avatarColors = [
  "bg-[#DC2626]",
  "bg-[#6366F1]",
  "bg-[#F59E0B]",
  "bg-[#EF4444]",
  "bg-[#8B5CF6]",
  "bg-[#EC4899]",
  "bg-[#10B981]",
  "bg-[#3B82F6]",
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
 * Format a relative date string (e.g., "2 days ago", "Today")
 */
export function formatRelativeDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
  return `${Math.floor(diffDays / 365)} years ago`;
}

/**
 * Format a date for display (e.g., "Jan 15, 2026")
 */
export function formatDisplayDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
