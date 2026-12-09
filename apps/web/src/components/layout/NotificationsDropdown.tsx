"use client";

import { useState, useRef, useEffect } from "react";
import {
  Bell,
  Check,
  CheckCheck,
  Calendar,
  FileText,
  RefreshCw,
  CheckSquare,
  AtSign,
  UserX,
  UserCheck,
  Video,
  XCircle,
  Clock,
  Mail,
  Briefcase,
  AlertCircle,
  MessageSquare,
  Send,
} from "lucide-react";
import { clsx } from "clsx";
import Link from "next/link";
import useSWR from "swr";
import { NotificationSkeleton } from "@/components/ui/Skeleton";
import { safeInternalHref } from "@/lib/shared-utils";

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
      refreshInterval: isOpen ? 15000 : 0,
      dedupingInterval: 5000,
      refreshWhenHidden: false,
      refreshWhenOffline: false,
      revalidateOnFocus: true,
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

  useEffect(() => {
    if (isOpen) {
      mutate().catch(() => {});
    }
  }, [isOpen, mutate]);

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

  const getNotificationIcon = (type: string) => {
    const iconClass = "w-4 h-4";
    switch (type) {
      case "INTERVIEW_SCHEDULED":
      case "INTERVIEW_RESCHEDULED":
        return <Calendar className={`${iconClass} text-purple-500`} />;
      case "INTERVIEW_REMINDER":
        return <Clock className={`${iconClass} text-amber-500`} />;
      case "INTERVIEW_CANCELLED":
        return <XCircle className={`${iconClass} text-red-500`} />;
      case "APPLICATION_RECEIVED":
        return <FileText className={`${iconClass} text-blue-600`} />;
      case "CANDIDATE_STATUS_CHANGED":
        return <RefreshCw className={`${iconClass} text-cyan-500`} />;
      case "CANDIDATE_REJECTED":
        return <UserX className={`${iconClass} text-red-500`} />;
      case "CANDIDATE_HIRED":
        return <UserCheck className={`${iconClass} text-emerald-500`} />;
      case "TASK_ASSIGNED":
      case "TASK_COMPLETED":
        return <CheckSquare className={`${iconClass} text-green-500`} />;
      case "MENTION":
        return <AtSign className={`${iconClass} text-indigo-500`} />;
      case "OFFER_EXTENDED":
        return <Mail className={`${iconClass} text-amber-500`} />;
      case "OFFER_ACCEPTED":
        return <CheckSquare className={`${iconClass} text-emerald-500`} />;
      case "OFFER_DECLINED":
        return <XCircle className={`${iconClass} text-red-500`} />;
      case "NEW_MESSAGE":
        return <MessageSquare className={`${iconClass} text-blue-600`} />;
      case "EMAIL_SENT":
        return <Send className={`${iconClass} text-sky-500`} />;
      case "JOB_PUBLISHED":
      case "JOB_CLOSED":
        return <Briefcase className={`${iconClass} text-slate-500`} />;
      case "APPROVAL_REQUIRED":
        return <AlertCircle className={`${iconClass} text-amber-500`} />;
      case "APPROVAL_GRANTED":
        return <Check className={`${iconClass} text-emerald-500`} />;
      case "APPROVAL_REJECTED":
        return <XCircle className={`${iconClass} text-red-500`} />;
      case "VIDEO_INTERVIEW":
        return <Video className={`${iconClass} text-purple-500`} />;
      default:
        return <Bell className={`${iconClass} text-gray-500`} />;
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
        className="relative p-2 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-800 transition-colors"
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={isOpen}
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 min-w-4 h-4 px-1 bg-red-500 text-white text-[10px] font-semibold rounded-full flex items-center justify-center">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-96 bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden z-50">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-gray-200">
            <h3 className="font-semibold text-gray-800">Notifications</h3>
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
              <div className="p-8 text-center text-gray-500">
                <Bell className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No notifications yet</p>
              </div>
            ) : (
              notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={clsx(
                    "flex items-start gap-3 p-4 border-b border-gray-200 hover:bg-gray-50 transition-colors",
                    !notification.read && "bg-blue-50"
                  )}
                >
                  {/* Icon */}
                  <div className="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center flex-shrink-0">
                    {getNotificationIcon(notification.type)}
                  </div>

                  {/* Content: opens the related job, applicant or task */}
                  {(() => {
                    const href = safeInternalHref(notification.actionUrl);
                    const body = (
                      <>
                        <p className="flex items-center gap-1.5 text-sm font-medium text-gray-800">
                          {!notification.read && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-label="Unread" />
                          )}
                          {notification.title}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">
                          {notification.message}
                        </p>
                        <p className="text-xs text-gray-400 mt-1">
                          {formatTime(notification.createdAt)}
                        </p>
                      </>
                    );
                    return href ? (
                      <Link
                        href={href}
                        onClick={() => {
                          if (!notification.read) markAsRead(notification.id);
                          setIsOpen(false);
                        }}
                        className="flex-1 min-w-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className="flex-1 min-w-0">{body}</div>
                    );
                  })()}

                  {/* Actions - only mark as read */}
                  {!notification.read && (
                    <button
                      onClick={() => markAsRead(notification.id)}
                      className="p-1.5 hover:bg-gray-200 rounded transition-colors flex-shrink-0"
                      title="Mark as read"
                      aria-label={`Mark "${notification.title}" as read`}
                    >
                      <Check className="w-4 h-4 text-gray-500" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          {notifications.length > 0 && (
            <div className="p-3 border-t border-gray-200 text-center">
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
