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
