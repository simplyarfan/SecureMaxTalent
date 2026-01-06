"use client";

import { useEffect, useCallback, useState } from "react";
import useSWR from "swr";

const HEARTBEAT_INTERVAL = 30000; // 30 seconds

// Fetcher for online users
const onlineUsersFetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to fetch online users");
  const data = await res.json();
  return data.data?.onlineUserIds || [];
};

/**
 * Hook to manage user presence and heartbeat
 * Call this in the main layout to keep user online
 */
export function usePresenceHeartbeat() {
  const sendHeartbeat = useCallback(async () => {
    try {
      await fetch("/api/presence/heartbeat", { method: "POST" });
    } catch (error) {
      console.error("Failed to send heartbeat:", error);
    }
  }, []);

  useEffect(() => {
    // Send initial heartbeat
    sendHeartbeat();

    // Set up interval for heartbeats
    const interval = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL);

    // Handle visibility change - send heartbeat when tab becomes visible
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        sendHeartbeat();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    // Handle beforeunload - optional cleanup
    const handleBeforeUnload = () => {
      // Use sendBeacon for reliable last-ditch request
      navigator.sendBeacon("/api/presence/heartbeat");
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [sendHeartbeat]);
}

/**
 * Hook to get online users for admin/manager views
 * @param enabled - Whether to enable polling
 * @returns Object with onlineUserIds array and loading state
 */
export function useOnlineUsers(enabled: boolean = true) {
  const { data, error, isLoading, mutate } = useSWR<string[]>(
    enabled ? "/api/presence/online" : null,
    onlineUsersFetcher,
    {
      refreshInterval: 10000, // Poll every 10 seconds for updates
      revalidateOnFocus: true,
      dedupingInterval: 5000,
    }
  );

  return {
    onlineUserIds: data || [],
    isLoading,
    error,
    refresh: mutate,
  };
}

/**
 * Check if a specific user is online
 */
export function useIsUserOnline(userId: string, onlineUserIds: string[]) {
  return onlineUserIds.includes(userId);
}
