"use client";

import { createContext, useContext } from "react";
import { usePresenceChannel } from "@/hooks/usePresence";
import { useUser } from "@/contexts/UserContext";

interface PresenceContextType {
  onlineUserIds: string[];
}

const PresenceContext = createContext<PresenceContextType>({
  onlineUserIds: [],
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

  return (
    <PresenceContext.Provider value={{ onlineUserIds }}>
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
