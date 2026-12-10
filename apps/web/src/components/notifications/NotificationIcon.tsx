import {
  AlertCircle,
  AtSign,
  Bell,
  Briefcase,
  Calendar,
  Check,
  CheckSquare,
  FileText,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  UserCheck,
  UserX,
  Video,
  XCircle,
} from "lucide-react";
import { clsx } from "clsx";
import type { LucideIcon } from "lucide-react";

// One calm icon per kind of event; colour is kept for the few that need attention
const ICONS: Record<string, LucideIcon> = {
  INTERVIEW_SCHEDULED: Calendar,
  INTERVIEW_RESCHEDULED: Calendar,
  INTERVIEW_REMINDER: Calendar,
  INTERVIEW_CANCELLED: XCircle,
  VIDEO_INTERVIEW: Video,
  APPLICATION_RECEIVED: FileText,
  CANDIDATE_STATUS_CHANGED: RefreshCw,
  CANDIDATE_REJECTED: UserX,
  CANDIDATE_HIRED: UserCheck,
  TASK_ASSIGNED: CheckSquare,
  TASK_COMPLETED: CheckSquare,
  MENTION: AtSign,
  OFFER_EXTENDED: Mail,
  OFFER_ACCEPTED: Check,
  OFFER_DECLINED: XCircle,
  NEW_MESSAGE: MessageSquare,
  EMAIL_SENT: Send,
  JOB_PUBLISHED: Briefcase,
  JOB_CLOSED: Briefcase,
  APPROVAL_REQUIRED: AlertCircle,
  APPROVAL_GRANTED: Check,
  APPROVAL_REJECTED: XCircle,
};

const NEEDS_ATTENTION = new Set(["APPROVAL_REQUIRED", "INTERVIEW_CANCELLED", "OFFER_DECLINED", "APPROVAL_REJECTED"]);

export function NotificationIcon({ type, className }: { type: string; className?: string }) {
  const Icon = ICONS[type] ?? Bell;
  return (
    <span
      className={clsx(
        "grid h-9 w-9 shrink-0 place-items-center rounded-full",
        NEEDS_ATTENTION.has(type) ? "bg-primary/10 text-primary" : "bg-surface text-ink-muted",
        className
      )}
    >
      <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
    </span>
  );
}
