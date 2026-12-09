"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Check } from "lucide-react";
import { safeInternalHref } from "@/lib/shared-utils";
import { NotificationIcon } from "@/components/notifications/NotificationIcon";
import { timeAgo, useNotifications } from "@/components/notifications/useNotifications";

// The menu only lists what is still unread; everything else lives on the Notifications page
const MENU_LIMIT = 8;

export function NotificationsDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { notifications, unreadCount, isLoading, markAsRead, markAllAsRead } = useNotifications();
  const unread = notifications.filter((n) => !n.read).slice(0, MENU_LIMIT);

  // Close on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className="relative grid h-10 w-10 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface hover:text-ink"
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={isOpen}
      >
        <Bell className="h-5 w-5" strokeWidth={1.8} />
        {unreadCount > 0 && (
          <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[380px] overflow-hidden rounded-2xl border border-line bg-white shadow-modal">
          <div className="flex items-center justify-between px-5 pb-3 pt-4">
            <div>
              <h3 className="text-[15px] font-semibold text-ink">Notifications</h3>
              <p className="text-xs text-ink-muted">
                {unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up"}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface hover:text-ink"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[420px] overflow-y-auto border-t border-line">
            {isLoading ? (
              <div className="space-y-3 p-5" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex gap-3">
                    <div className="h-9 w-9 animate-pulse rounded-full bg-surface" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-2/3 animate-pulse rounded bg-surface" />
                      <div className="h-3 w-full animate-pulse rounded bg-surface" />
                    </div>
                  </div>
                ))}
              </div>
            ) : unread.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-surface text-ink-muted">
                  <Check className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-medium text-ink">Nothing new</p>
                <p className="mt-0.5 text-xs text-ink-muted">New activity will show up here.</p>
              </div>
            ) : (
              <ul>
                {unread.map((n) => {
                  const href = safeInternalHref(n.actionUrl);
                  const body = (
                    <>
                      <p className="text-sm font-medium text-ink">{n.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-[13px] text-ink-muted">{n.message}</p>
                      <p className="mt-1 text-xs text-ink-soft">{timeAgo(n.createdAt)}</p>
                    </>
                  );
                  return (
                    <li key={n.id} className="group flex items-start gap-3 border-b border-line px-5 py-3.5 last:border-b-0 hover:bg-surface/60">
                      <NotificationIcon type={n.type} />
                      {href ? (
                        <Link
                          href={href}
                          onClick={() => {
                            markAsRead(n.id);
                            setIsOpen(false);
                          }}
                          className="min-w-0 flex-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
                        >
                          {body}
                        </Link>
                      ) : (
                        <div className="min-w-0 flex-1">{body}</div>
                      )}
                      <button
                        type="button"
                        onClick={() => markAsRead(n.id)}
                        title="Mark as read"
                        aria-label={`Mark "${n.title}" as read`}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-white hover:text-ink"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <Link
            href="/dashboard/notifications"
            onClick={() => setIsOpen(false)}
            className="block border-t border-line px-5 py-3 text-center text-sm font-medium text-ink transition-colors hover:bg-surface"
          >
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
