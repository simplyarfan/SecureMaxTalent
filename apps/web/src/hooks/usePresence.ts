"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { getPusherClient, disconnectPusher } from "@/lib/pusher-client";
import type { PresenceChannel, Members } from "pusher-js";

/**
 * Hook to manage Pusher presence connection.
 * Connects to a company-scoped presence channel for real-time online/offline tracking.
 *
 * @param companyId - The company ID to scope the presence channel
 * @param userId - Current user's ID
 * @param enabled - Only connect when true (user authenticated)
 */
export function usePresenceChannel(
  companyId: string | undefined,
  userId: string | undefined,
  enabled: boolean = true
) {
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const channelRef = useRef<PresenceChannel | null>(null);

  const updateMembers = useCallback((members: Members) => {
    const ids: string[] = [];
    members.each((member: { id: string }) => {
      ids.push(member.id);
    });
    setOnlineUserIds(ids);
  }, []);

  useEffect(() => {
    if (!enabled || !companyId || !userId) return;

    const pusher = getPusherClient();
    const channelName = `presence-company-${companyId}`;
    const channel = pusher.subscribe(channelName) as PresenceChannel;
    channelRef.current = channel;

    // When subscription succeeds, get initial member list
    channel.bind("pusher:subscription_succeeded", (members: Members) => {
      updateMembers(members);
    });

    // When a new member comes online
    channel.bind("pusher:member_added", () => {
      if (channel.members) {
        updateMembers(channel.members);
      }
    });

    // When a member goes offline
    channel.bind("pusher:member_removed", () => {
      if (channel.members) {
        updateMembers(channel.members);
      }
    });

    return () => {
      channel.unbind_all();
      pusher.unsubscribe(channelName);
      channelRef.current = null;
    };
  }, [enabled, companyId, userId, updateMembers]);

  return { onlineUserIds };
}

/**
 * Hook to get online users for admin/manager views.
 * Wraps usePresenceChannel with a simpler API.
 */
export function useOnlineUsers(
  companyId: string | undefined,
  userId: string | undefined,
  enabled: boolean = true
) {
  const { onlineUserIds } = usePresenceChannel(companyId, userId, enabled);

  return {
    onlineUserIds,
    isLoading: false, // Pusher is always "loaded" once connected
  };
}

/**
 * Check if a specific user is online
 */
export function useIsUserOnline(userId: string, onlineUserIds: string[]) {
  return onlineUserIds.includes(userId);
}

/**
 * Disconnect Pusher entirely (call on logout)
 */
export function cleanupPresence() {
  disconnectPusher();
}
