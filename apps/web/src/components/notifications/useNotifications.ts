"use client";

import { useCallback } from "react";
import useSWR from "swr";

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  actionUrl: string | null;
  createdAt: string;
}

interface NotificationsResponse {
  success: boolean;
  data: AppNotification[];
  unreadCount: number;
}

// One list shared by the bell menu and the Notifications page, so the page opens instantly
const NOTIFICATIONS_KEY = "/api/notifications?limit=50";
const REFRESH_MS = 30_000;

/** The signed-in user's latest notifications, with optimistic read actions. */
export function useNotifications() {
  const { data, mutate, isLoading } = useSWR<NotificationsResponse>(NOTIFICATIONS_KEY, {
    refreshInterval: REFRESH_MS,
    refreshWhenHidden: false,
    revalidateOnFocus: true,
    keepPreviousData: true,
  });

  const notifications = data?.success ? data.data : [];
  const unreadCount = data?.unreadCount ?? 0;

  const markAsRead = useCallback(
    async (id: string) => {
      await mutate(
        async (prev) => {
          await fetch(`/api/notifications/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ read: true }),
          });
          return prev;
        },
        {
          optimisticData: (prev) =>
            prev
              ? {
                  ...prev,
                  data: prev.data.map((n) => (n.id === id ? { ...n, read: true } : n)),
                  unreadCount: Math.max(0, prev.unreadCount - (prev.data.find((n) => n.id === id && !n.read) ? 1 : 0)),
                }
              : (prev as unknown as NotificationsResponse),
          populateCache: false,
          revalidate: true,
          rollbackOnError: true,
        }
      );
    },
    [mutate]
  );

  const markAllAsRead = useCallback(async () => {
    await mutate(
      async (prev) => {
        await fetch("/api/notifications?action=mark-all-read", { method: "POST" });
        return prev;
      },
      {
        optimisticData: (prev) =>
          prev
            ? { ...prev, data: prev.data.map((n) => ({ ...n, read: true })), unreadCount: 0 }
            : (prev as unknown as NotificationsResponse),
        populateCache: false,
        revalidate: true,
        rollbackOnError: true,
      }
    );
  }, [mutate]);

  return { notifications, unreadCount, isLoading: isLoading && !data, markAsRead, markAllAsRead };
}

/** "Just now", "5m ago", "Yesterday", or a short date. */
export function timeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const mins = Math.floor((now.getTime() - date.getTime()) / 60_000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}
