"use client";

import { createContext, useContext } from "react";
import { usePresenceChannel } from "@/hooks/usePresence";
import { useUser } from "@/contexts/UserContext";

interface PresenceContextType {
  onlineUserIds: string[];
  /** False when Pusher isn't configured, so the UI can hide online status. */
  presenceEnabled: boolean;
}

const PRESENCE_ENABLED = Boolean(
  process.env.NEXT_PUBLIC_PUSHER_KEY && process.env.NEXT_PUBLIC_PUSHER_CLUSTER
);

const PresenceContext = createContext<PresenceContextType>({
  onlineUserIds: [],
  presenceEnabled: PRESENCE_ENABLED,
});

/**
 * Provides real-time online/offline presence tracking via Pusher.
 * Connects to a company-scoped presence channel when the user is authenticated.
 */
export function PresenceProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useUser();
  const { onlineUserIds } = usePresenceChannel(
    user?.companyId,
    user?.id,
    isAuthenticated
  );

  // The signed-in user is always online, even before the channel connects.
  const ids =
    user?.id && !onlineUserIds.includes(user.id)
      ? [...onlineUserIds, user.id]
      : onlineUserIds;

  return (
    <PresenceContext.Provider value={{ onlineUserIds: ids, presenceEnabled: PRESENCE_ENABLED }}>
      {children}
    </PresenceContext.Provider>
  );
}

/**
 * Hook to access online user IDs from any component inside PresenceProvider.
 */
export function usePresence() {
  return useContext(PresenceContext);
}
