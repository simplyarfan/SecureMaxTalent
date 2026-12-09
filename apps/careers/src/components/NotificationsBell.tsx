"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { Bell, CalendarCheck, CheckCheck, FileText, Info } from "lucide-react";
import { clsx } from "clsx";

interface PortalNotification {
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
  data: PortalNotification[];
  unreadCount?: number;
}

const POLL_INTERVAL_MS = 60_000;
const MINUTE_MS = 60_000;

function timeAgo(date: string): string {
  const minutes = Math.floor((Date.now() - new Date(date).getTime()) / MINUTE_MS);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function iconFor(type: string) {
  if (type.startsWith("INTERVIEW")) return CalendarCheck;
  if (type.startsWith("APPLICATION") || type === "STATUS_CHANGED") return FileText;
  return Info;
}

/**
 * Bell in the portal header. Shows the candidate's notifications (interviews booked,
 * status changes and so on) that the HR dashboard creates for them.
 */
export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data, mutate } = useSWR<NotificationsResponse>("/api/portal/notifications", {
    refreshInterval: POLL_INTERVAL_MS,
  });

  const items = data?.success ? data.data : [];
  const unread = data?.unreadCount ?? items.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markRead = async (id: string) => {
    await mutate(
      async (current) => {
        await fetch(`/api/portal/notifications/${id}/read`, { method: "POST" });
        if (!current) return current;
        return {
          ...current,
          data: current.data.map((n) => (n.id === id ? { ...n, read: true } : n)),
          unreadCount: Math.max(0, (current.unreadCount ?? 1) - 1),
        };
      },
      { revalidate: false }
    );
  };

  const markAllRead = async () => {
    await mutate(
      async (current) => {
        await fetch("/api/portal/notifications/mark-all-read", { method: "POST" });
        if (!current) return current;
        return { ...current, data: current.data.map((n) => ({ ...n, read: true })), unreadCount: 0 };
      },
      { revalidate: false }
    );
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        className={clsx(
          "relative grid h-10 w-10 place-items-center rounded-lg transition-colors",
          open ? "bg-surface text-ink" : "text-ink-muted hover:bg-surface hover:text-ink"
        )}
      >
        <Bell className="h-5 w-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-full z-50 mt-2 w-[min(380px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-white shadow-modal"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-muted hover:text-ink"
              >
                <CheckCheck className="h-4 w-4" aria-hidden /> Mark all read
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              You&apos;re all caught up. Updates on your applications will show here.
            </p>
          ) : (
            <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
              {items.map((n) => {
                const Icon = iconFor(n.type);
                const body = (
                  <>
                    <span
                      className={clsx(
                        "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full",
                        n.read ? "bg-surface text-ink-muted" : "bg-primary-100 text-primary-700"
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={clsx("block text-sm", n.read ? "text-ink-muted" : "font-semibold text-ink")}>
                        {n.title}
                      </span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-ink-muted">{n.message}</span>
                      <span className="mt-1 block font-mono text-[11px] text-ink-soft">{timeAgo(n.createdAt)}</span>
                    </span>
                    {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                  </>
                );
                const className = "flex w-full gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface/70";
                return (
                  <li key={n.id}>
                    {n.actionUrl ? (
                      <Link
                        href={n.actionUrl}
                        className={className}
                        onClick={() => {
                          if (!n.read) void markRead(n.id);
                          setOpen(false);
                        }}
                      >
                        {body}
                      </Link>
                    ) : (
                      <button type="button" className={className} onClick={() => !n.read && markRead(n.id)}>
                        {body}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
