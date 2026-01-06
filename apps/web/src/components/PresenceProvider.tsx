"use client";

import { usePresenceHeartbeat } from "@/hooks/usePresence";

/**
 * Wrapper component that enables presence tracking via heartbeat.
 * Add this inside UserProvider in the dashboard layout.
 */
export function PresenceProvider({ children }: { children: React.ReactNode }) {
  usePresenceHeartbeat();
  return <>{children}</>;
}
