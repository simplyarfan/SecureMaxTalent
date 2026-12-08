/**
 * Shared utility functions used across multiple components
 */

/**
 * Avatar background colors for user initials
 * Used in candidates, jobs, and modal components
 */
export const avatarColors = [
  "bg-primary-600",
  "bg-indigo-500",
  "bg-amber-500",
  "bg-red-500",
  "bg-violet-500",
  "bg-[#EC4899]",
  "bg-emerald-500",
  "bg-blue-500",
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
