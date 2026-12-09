"use client";

import { useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import useSWR from "swr";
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
  ChevronLeft,
} from "lucide-react";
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

interface NotificationsClientProps {
  initialData?: NotificationsResponse | null;
}

const getNotificationIcon = (type: string) => {
  const iconClass = "w-5 h-5";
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
  if (diffMins < 60) return `${diffMins} ${diffMins === 1 ? "minute" : "minutes"} ago`;
  if (diffHours < 24) return `${diffHours} ${diffHours === 1 ? "hour" : "hours"} ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
};

export default function NotificationsClient() {
  const [filter, setFilter] = useState<"unread" | "read">("unread");

  // Fetch notifications based on filter
  const { data, mutate } = useSWR<NotificationsResponse>(
    `/api/notifications?limit=100${filter === "unread" ? "&unread=true" : "&read=true"}`,
    {
      refreshInterval: 30000,
    }
  );

  const notifications = data?.success ? data.data : [];
  const unreadCount = data?.unreadCount || 0;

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
      mutate();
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

  // Group notifications by date
  const groupedNotifications = notifications.reduce((acc, notification) => {
    const date = new Date(notification.createdAt);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    let groupKey: string;
    if (date.toDateString() === today.toDateString()) {
      groupKey = "Today";
    } else if (date.toDateString() === yesterday.toDateString()) {
      groupKey = "Yesterday";
    } else if (date > new Date(today.setDate(today.getDate() - 7))) {
      groupKey = "This Week";
    } else {
      groupKey = "Earlier";
    }

    if (!acc[groupKey]) {
      acc[groupKey] = [];
    }
    acc[groupKey].push(notification);
    return acc;
  }, {} as Record<string, Notification[]>);

  const groupOrder = ["Today", "Yesterday", "This Week", "Earlier"];

  return (
    <div className="min-h-[calc(100vh-56px)] bg-gray-50">
      <div className="max-w-4xl mx-auto px-6 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard"
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ChevronLeft className="w-5 h-5 text-gray-500" />
            </Link>
            <div>
              <h1 className="text-xl font-semibold text-gray-800">Notifications</h1>
              <p className="text-sm text-gray-500">
                {unreadCount > 0 ? `${unreadCount} unread` : "All caught up!"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Filter */}
            <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-lg p-1">
              <button
                onClick={() => setFilter("unread")}
                className={clsx(
                  "px-3 py-1.5 text-sm font-medium rounded-md transition-colors",
                  filter === "unread"
                    ? "bg-gray-100 text-gray-800"
                    : "text-gray-500 hover:text-gray-800"
                )}
              >
                Unread
                {unreadCount > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.5 bg-primary text-white text-xs rounded-full">
                    {unreadCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => setFilter("read")}
                className={clsx(
                  "px-3 py-1.5 text-sm font-medium rounded-md transition-colors",
                  filter === "read"
                    ? "bg-gray-100 text-gray-800"
                    : "text-gray-500 hover:text-gray-800"
                )}
              >
                Read
              </button>
            </div>

            {/* Mark all as read */}
            {filter === "unread" && unreadCount > 0 && (
              <button
                onClick={markAllAsRead}
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-primary hover:bg-primary/5 rounded-lg transition-colors"
              >
                <CheckCheck className="w-4 h-4" />
                Mark all read
              </button>
            )}
          </div>
        </div>

        {/* Notifications List */}
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          {!data ? (
            <div className="divide-y divide-gray-200">
              <NotificationSkeleton />
              <NotificationSkeleton />
              <NotificationSkeleton />
              <NotificationSkeleton />
              <NotificationSkeleton />
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Bell className="w-8 h-8 text-gray-400" />
              </div>
              <h3 className="text-lg font-medium text-gray-800 mb-1">
                {filter === "unread" ? "No unread notifications" : "No read notifications"}
              </h3>
              <p className="text-sm text-gray-500">
                {filter === "unread"
                  ? "You're all caught up!"
                  : "Notifications you've read will appear here."}
              </p>
            </div>
          ) : (
            <div>
              {groupOrder.map((group) => {
                const groupNotifications = groupedNotifications[group];
                if (!groupNotifications?.length) return null;

                return (
                  <div key={group}>
                    <div className="px-4 py-2 bg-gray-50 border-b border-gray-200">
                      <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                        {group}
                      </span>
                    </div>
                    <div className="divide-y divide-gray-200">
                      {groupNotifications.map((notification) => (
                        <div
                          key={notification.id}
                          className={clsx(
                            "flex items-start gap-4 p-4",
                            !notification.read && "bg-blue-50"
                          )}
                        >
                          {/* Icon */}
                          <div className="w-10 h-10 rounded-lg bg-gray-50 flex items-center justify-center flex-shrink-0">
                            {getNotificationIcon(notification.type)}
                          </div>

                          {/* Content: opens the related job, applicant or task */}
                          {(() => {
                            const href = safeInternalHref(notification.actionUrl);
                            const body = (
                              <>
                                <p className={clsx(
                                  "text-sm text-gray-800",
                                  !notification.read && "font-medium",
                                  href && "group-hover:text-primary transition-colors"
                                )}>
                                  {notification.title}
                                </p>
                                <p className="text-sm text-gray-500 mt-0.5">
                                  {notification.message}
                                </p>
                                <p className="text-xs text-gray-400 mt-1.5">
                                  {formatTime(notification.createdAt)}
                                </p>
                              </>
                            );
                            return href ? (
                              <Link
                                href={href}
                                onClick={() => {
                                  if (!notification.read) markAsRead(notification.id);
                                }}
                                className="group flex-1 min-w-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
                              >
                                {body}
                              </Link>
                            ) : (
                              <div className="flex-1 min-w-0">{body}</div>
                            );
                          })()}

                          {/* Mark as read button - only for unread */}
                          {!notification.read && (
                            <button
                              onClick={() => markAsRead(notification.id)}
                              aria-label={`Mark "${notification.title}" as read`}
                              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-gray-500 hover:text-primary hover:bg-primary/5 rounded-md transition-colors flex-shrink-0"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Mark read
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
