"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { Bell, Check } from "lucide-react";
import { safeInternalHref } from "@/lib/shared-utils";
import { NotificationIcon } from "@/components/notifications/NotificationIcon";
import { timeAgo, useNotifications } from "@/components/notifications/useNotifications";
import type { AppNotification } from "@/components/notifications/useNotifications";

type Filter = "unread" | "all";

const GROUP_ORDER = ["Today", "Yesterday", "This week", "Earlier"] as const;
type Group = (typeof GROUP_ORDER)[number];
const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;

function groupFor(dateString: string): Group {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const t = new Date(dateString).getTime();
  if (t >= startOfToday.getTime()) return "Today";
  if (t >= startOfToday.getTime() - DAY_MS) return "Yesterday";
  if (t >= startOfToday.getTime() - WEEK_DAYS * DAY_MS) return "This week";
  return "Earlier";
}

export default function NotificationsPage() {
  const [filter, setFilter] = useState<Filter>("unread");
  const { notifications, unreadCount, isLoading, markAsRead, markAllAsRead } = useNotifications();

  // Filtering happens here, so switching tabs is instant
  const grouped = useMemo(() => {
    const visible = filter === "unread" ? notifications.filter((n) => !n.read) : notifications;
    const groups = new Map<Group, AppNotification[]>();
    for (const n of visible) {
      const g = groupFor(n.createdAt);
      groups.set(g, [...(groups.get(g) ?? []), n]);
    }
    return GROUP_ORDER.filter((g) => groups.has(g)).map((g) => ({ group: g, items: groups.get(g)! }));
  }, [notifications, filter]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-ink">Notifications</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-line bg-white p-1" role="tablist" aria-label="Show">
            {(["unread", "all"] as const).map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={clsx(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  filter === f ? "bg-ink text-white" : "text-ink-muted hover:text-ink"
                )}
              >
                {f === "unread" ? "Unread" : "All"}
              </button>
            ))}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              className="rounded-lg border border-line bg-white px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface"
            >
              Mark all read
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        {isLoading ? (
          <div className="space-y-4 p-6" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex gap-3">
                <div className="h-9 w-9 animate-pulse rounded-full bg-surface" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/2 animate-pulse rounded bg-surface" />
                  <div className="h-3 w-5/6 animate-pulse rounded bg-surface" />
                </div>
              </div>
            ))}
          </div>
        ) : grouped.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-surface text-ink-muted">
              {filter === "unread" ? <Check className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
            </div>
            <p className="mt-3 font-medium text-ink">{filter === "unread" ? "Nothing unread" : "No notifications yet"}</p>
            <p className="mt-1 text-sm text-ink-muted">
              {filter === "unread" ? "New activity on your jobs and candidates shows up here." : "Activity will appear here."}
            </p>
          </div>
        ) : (
          grouped.map(({ group, items }) => (
            <section key={group}>
              <h2 className="border-b border-line bg-surface/50 px-6 py-2 text-xs font-medium text-ink-muted">{group}</h2>
              <ul>
                {items.map((n) => {
                  const href = safeInternalHref(n.actionUrl);
                  const body = (
                    <>
                      <p className={clsx("text-sm text-ink", !n.read && "font-medium")}>{n.title}</p>
                      <p className="mt-0.5 text-sm text-ink-muted">{n.message}</p>
                      <p className="mt-1 text-xs text-ink-soft">{timeAgo(n.createdAt)}</p>
                    </>
                  );
                  return (
                    <li key={n.id} className="flex items-start gap-3 border-b border-line px-6 py-4 last:border-b-0">
                      <NotificationIcon type={n.type} />
                      {href ? (
                        <Link
                          href={href}
                          onClick={() => {
                            if (!n.read) markAsRead(n.id);
                          }}
                          className="min-w-0 flex-1 rounded hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
                        >
                          {body}
                        </Link>
                      ) : (
                        <div className="min-w-0 flex-1">{body}</div>
                      )}
                      {!n.read ? (
                        <button
                          type="button"
                          onClick={() => markAsRead(n.id)}
                          aria-label={`Mark "${n.title}" as read`}
                          className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface hover:text-ink"
                        >
                          Mark read
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
