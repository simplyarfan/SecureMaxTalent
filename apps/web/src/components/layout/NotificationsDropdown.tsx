"use client";

import { useState, useRef, useEffect } from "react";
import { Bell, Check, CheckCheck, Trash2, ExternalLink } from "lucide-react";
import { clsx } from "clsx";
import Link from "next/link";
import useSWR from "swr";
import { NotificationSkeleton } from "@/components/ui/Skeleton";

interface Notification {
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
  data: Notification[];
  unreadCount: number;
}

export function NotificationsDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Use SWR for real-time notifications - always fetching
  const { data, mutate } = useSWR<NotificationsResponse>(
    "/api/notifications?limit=10",
    {
      refreshInterval: 15000, // Refresh every 15 seconds
      revalidateOnFocus: true,
      dedupingInterval: 2000,
    }
  );

  const notifications = data?.success ? data.data : [];
  const unreadCount = data?.unreadCount || 0;

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const markAsRead = async (id: string) => {
    // Optimistic update
    mutate(
      (prev) =>
        prev
          ? {
              ...prev,
              data: prev.data.map((n) => (n.id === id ? { ...n, read: true } : n)),
              unreadCount: Math.max(0, prev.unreadCount - 1),
            }
          : prev,
      false
    );

    try {
      await fetch(`/api/notifications/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ read: true }),
      });
      mutate();
    } catch (error) {
      console.error("Error marking as read:", error);
      mutate(); // Revert on error
    }
  };

  const markAllAsRead = async () => {
    // Optimistic update
    mutate(
      (prev) =>
        prev
          ? {
              ...prev,
              data: prev.data.map((n) => ({ ...n, read: true })),
              unreadCount: 0,
            }
          : prev,
      false
    );

    try {
      await fetch("/api/notifications?action=mark-all-read", { method: "POST" });
      mutate();
    } catch (error) {
      console.error("Error marking all as read:", error);
      mutate();
    }
  };

  const deleteNotification = async (id: string) => {
    const wasUnread = notifications.find((n) => n.id === id)?.read === false;

    // Optimistic update
    mutate(
      (prev) =>
        prev
          ? {
              ...prev,
              data: prev.data.filter((n) => n.id !== id),
              unreadCount: wasUnread ? Math.max(0, prev.unreadCount - 1) : prev.unreadCount,
            }
          : prev,
      false
    );

    try {
      await fetch(`/api/notifications/${id}`, { method: "DELETE" });
      mutate();
    } catch (error) {
      console.error("Error deleting notification:", error);
      mutate();
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "INTERVIEW_SCHEDULED":
        return "\u{1F4C5}";
      case "APPLICATION_RECEIVED":
        return "\u{1F4CB}";
      case "CANDIDATE_STATUS_CHANGED":
        return "\u{1F504}";
      case "TASK_ASSIGNED":
        return "\u{2705}";
      case "MENTION":
        return "@";
      default:
        return "\u{1F514}";
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded hover:bg-[#F3F4F6] text-[#6B7280] hover:text-[#1F2937] transition-colors"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 min-w-4 h-4 px-1 bg-[#EF4444] text-white text-[10px] font-semibold rounded-full flex items-center justify-center">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-96 bg-white rounded-xl shadow-lg border border-[#E5E7EB] overflow-hidden z-50">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-[#E5E7EB]">
            <h3 className="font-semibold text-[#1F2937]">Notifications</h3>
            {unreadCount > 0 && (
              <button
                onClick={markAllAsRead}
                className="flex items-center gap-1 text-xs text-primary hover:text-primary-hover transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {/* Notifications List */}
          <div className="max-h-96 overflow-y-auto">
            {!data ? (
              // Skeleton loading state
              <>
                <NotificationSkeleton />
                <NotificationSkeleton />
                <NotificationSkeleton />
              </>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center text-[#6B7280]">
                <Bell className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No notifications yet</p>
              </div>
            ) : (
              notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={clsx(
                    "flex items-start gap-3 p-4 border-b border-[#E5E7EB] hover:bg-[#F9FAFB] transition-colors",
                    !notification.read && "bg-[#EFF6FF]"
                  )}
                >
                  {/* Icon */}
                  <span className="text-lg">
                    {getNotificationIcon(notification.type)}
                  </span>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#1F2937]">
                      {notification.title}
                    </p>
                    <p className="text-xs text-[#6B7280] mt-0.5 line-clamp-2">
                      {notification.message}
                    </p>
                    <p className="text-xs text-[#9CA3AF] mt-1">
                      {formatTime(notification.createdAt)}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1">
                    {notification.actionUrl && (
                      <Link
                        href={notification.actionUrl}
                        onClick={() => {
                          if (!notification.read) markAsRead(notification.id);
                          setIsOpen(false);
                        }}
                        className="p-1 hover:bg-[#E5E7EB] rounded transition-colors"
                      >
                        <ExternalLink className="w-4 h-4 text-[#6B7280]" />
                      </Link>
                    )}
                    {!notification.read && (
                      <button
                        onClick={() => markAsRead(notification.id)}
                        className="p-1 hover:bg-[#E5E7EB] rounded transition-colors"
                        title="Mark as read"
                      >
                        <Check className="w-4 h-4 text-[#6B7280]" />
                      </button>
                    )}
                    <button
                      onClick={() => deleteNotification(notification.id)}
                      className="p-1 hover:bg-[#FEE2E2] rounded transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4 text-[#6B7280] hover:text-[#DC2626]" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          {notifications.length > 0 && (
            <div className="p-3 border-t border-[#E5E7EB] text-center">
              <Link
                href="/dashboard/notifications"
                onClick={() => setIsOpen(false)}
                className="text-sm text-primary hover:text-primary-hover transition-colors"
              >
                View all notifications
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
