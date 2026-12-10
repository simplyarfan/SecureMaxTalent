"use client";

import { clsx } from "clsx";
import {
  UserPlus,
  Briefcase,
  Calendar,
  ArrowRight,
  XCircle,
  CheckCircle,
  MessageSquare,
  Activity,
  Send,
} from "lucide-react";
import type { TimelineEvent } from "./types";

// Icon component mapper for timeline
const TimelineIconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  UserPlus,
  Briefcase,
  Calendar,
  ArrowRight,
  XCircle,
  CheckCircle,
  MessageSquare,
  Activity,
  Send,
};

const formatTimelineDate = (dateString: string) => {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return `Today at ${date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  } else if (diffDays === 1) {
    return `Yesterday at ${date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  } else if (diffDays < 7) {
    return `${diffDays} days ago`;
  } else {
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
};

export default function TimelineTab({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white px-6 py-12 text-center">
        <Activity className="mb-3 h-6 w-6 text-ink-soft" />
        <p className="text-[15px] font-medium text-ink">Nothing has happened yet</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-white p-6">
      <div className="relative">
        {/* Timeline line */}
        <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-line" />

        <div className="space-y-4">
          {events.map((event) => {
            const IconComponent = TimelineIconMap[event.icon] || Activity;
            return (
              <div key={event.id} className="relative flex items-start gap-4 pl-0">
                {/* Icon circle */}
                <div
                  className={clsx(
                    "relative z-10 w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                    event.iconBg
                  )}
                >
                  <IconComponent className={clsx("w-4 h-4", event.iconColor)} />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 pt-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-medium text-ink">
                      {event.title}
                    </p>
                    <span className="text-xs text-ink-soft">
                      {formatTimelineDate(event.timestamp)}
                    </span>
                  </div>
                  <p className="text-sm text-ink-muted mt-0.5">
                    {event.description}
                  </p>
                  {event.user && (
                    <p className="text-xs text-ink-soft mt-1">
                      by {event.user.fullName}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
