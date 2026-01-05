"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import useSWR from "swr";
import {
  Briefcase,
  MapPin,
  Building2,
  Clock,
  LogOut,
  Loader2,
  FileText,
  Users,
  Settings,
  Search,
  Calendar,
  Mail,
  LayoutDashboard,
} from "lucide-react";
import { clsx } from "clsx";

interface Interview {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  type: string;
  status: string;
  meetingUrl?: string;
  location?: string;
}

interface Application {
  id: string;
  status: string;
  appliedAt: string;
  job: {
    id: string;
    title: string;
    location: string;
    employmentType: string;
    company: {
      id: string;
      name: string;
      logoUrl?: string;
    };
  };
  interviews?: Interview[];
}

interface UserData {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  avatarUrl?: string;
  isEmailVerified: boolean;
  applications: Application[];
}

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Not authenticated");
  return res.json();
};

const formatStatus = (status: string) => {
  const statuses: Record<string, { label: string; color: string; bgColor: string; step: number }> = {
    NEW: { label: "Under Review", color: "text-blue-600", bgColor: "bg-blue-50 border-blue-200", step: 1 },
    SCREENING: { label: "Screening", color: "text-purple-600", bgColor: "bg-purple-50 border-purple-200", step: 2 },
    INTERVIEW: { label: "Interview", color: "text-indigo-600", bgColor: "bg-indigo-50 border-indigo-200", step: 3 },
    OFFER: { label: "Offer", color: "text-green-600", bgColor: "bg-green-50 border-green-200", step: 4 },
    HIRED: { label: "Hired", color: "text-white", bgColor: "bg-green-600 border-green-600", step: 5 },
    REJECTED: { label: "Not Selected", color: "text-slate-500", bgColor: "bg-slate-50 border-slate-200", step: 0 },
    WITHDRAWN: { label: "Withdrawn", color: "text-slate-400", bgColor: "bg-slate-50 border-slate-200", step: 0 },
    HIRED_ELSEWHERE: { label: "Position Filled", color: "text-slate-400", bgColor: "bg-slate-50 border-slate-200", step: 0 },
  };
  return statuses[status] || { label: status, color: "text-slate-600", bgColor: "bg-slate-50 border-slate-200", step: 0 };
};

const formatEmploymentType = (type: string) => {
  const types: Record<string, string> = {
    FULL_TIME: "Full-time",
    PART_TIME: "Part-time",
    CONTRACT: "Contract",
    INTERNSHIP: "Internship",
    REMOTE: "Remote",
  };
  return types[type] || type;
};

const getRelativeTime = (date: string) => {
  const now = new Date();
  const applied = new Date(date);
  const diffDays = Math.floor((now.getTime() - applied.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  return `${Math.floor(diffDays / 30)} months ago`;
};

// Application Timeline Component
function ApplicationTimeline({ status }: { status: string }) {
  const statusInfo = formatStatus(status);
  const steps = [
    { label: "Applied", step: 1 },
    { label: "Screening", step: 2 },
    { label: "Interview", step: 3 },
    { label: "Offer", step: 4 },
    { label: "Hired", step: 5 },
  ];

  const currentStep = statusInfo.step;
  const isRejected = ["REJECTED", "WITHDRAWN", "HIRED_ELSEWHERE"].includes(status);

  if (isRejected) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-400">
        <div className="w-2 h-2 rounded-full bg-slate-300" />
        <span>{statusInfo.label}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1">
      {steps.map((step, idx) => (
        <div key={step.step} className="flex items-center">
          <div
            className={clsx(
              "w-2 h-2 rounded-full transition-colors",
              currentStep >= step.step ? "bg-primary" : "bg-slate-200"
            )}
            title={step.label}
          />
          {idx < steps.length - 1 && (
            <div
              className={clsx(
                "w-4 h-0.5 transition-colors",
                currentStep > step.step ? "bg-primary" : "bg-slate-200"
              )}
            />
          )}
        </div>
      ))}
      <span className={clsx("ml-2 text-xs font-medium", statusInfo.color)}>
        {statusInfo.label}
      </span>
    </div>
  );
}

// Calendar View Component
function CalendarView({ applications }: { applications: Application[] }) {
  const [currentDate, setCurrentDate] = useState(new Date());

  const daysInMonth = new Date(
    currentDate.getFullYear(),
    currentDate.getMonth() + 1,
    0
  ).getDate();

  const firstDayOfMonth = new Date(
    currentDate.getFullYear(),
    currentDate.getMonth(),
    1
  ).getDay();

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const prevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const today = new Date();
  const isToday = (day: number) =>
    today.getDate() === day &&
    today.getMonth() === currentDate.getMonth() &&
    today.getFullYear() === currentDate.getFullYear();

  // Get all scheduled interviews with their application info
  const allInterviews = applications.flatMap((app) =>
    (app.interviews || []).map((interview) => ({
      ...interview,
      jobTitle: app.job.title,
      companyName: app.job.company.name,
    }))
  );

  // Get interviews for a specific day
  const getInterviewsForDay = (day: number) => {
    return allInterviews.filter((interview) => {
      const interviewDate = new Date(interview.scheduledAt);
      return (
        interviewDate.getDate() === day &&
        interviewDate.getMonth() === currentDate.getMonth() &&
        interviewDate.getFullYear() === currentDate.getFullYear()
      );
    });
  };

  // Format time from date string
  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  };

  // Format interview type
  const formatInterviewType = (type: string) => {
    const types: Record<string, string> = {
      PHONE_SCREEN: "Phone",
      VIDEO: "Video",
      ONSITE: "On-site",
      PANEL: "Panel",
      TECHNICAL: "Technical",
    };
    return types[type] || type;
  };

  // Generate calendar days
  const calendarDays = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    calendarDays.push(null);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    calendarDays.push(day);
  }

  return (
    <div className="p-6">
      {/* Calendar Header */}
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-slate-900">
          {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
        </h3>
        <div className="flex items-center gap-2">
          <button
            onClick={prevMonth}
            className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            onClick={() => setCurrentDate(new Date())}
            className="px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/5 rounded-lg transition-colors"
          >
            Today
          </button>
          <button
            onClick={nextMonth}
            className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Day Headers */}
      <div className="grid grid-cols-7 gap-1 mb-2">
        {dayNames.map((day) => (
          <div key={day} className="text-center text-xs font-medium text-slate-500 py-2">
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-1">
        {calendarDays.map((day, idx) => {
          const dayInterviews = day !== null ? getInterviewsForDay(day) : [];
          return (
            <div
              key={idx}
              className={clsx(
                "min-h-[80px] p-2 rounded-lg border transition-colors",
                day === null
                  ? "bg-slate-50 border-transparent"
                  : isToday(day)
                  ? "bg-primary/5 border-primary"
                  : dayInterviews.length > 0
                  ? "bg-indigo-50 border-indigo-200"
                  : "bg-white border-slate-200 hover:border-slate-300"
              )}
            >
              {day !== null && (
                <>
                  <span
                    className={clsx(
                      "text-sm font-medium",
                      isToday(day) ? "text-primary" : dayInterviews.length > 0 ? "text-indigo-700" : "text-slate-700"
                    )}
                  >
                    {day}
                  </span>
                  {dayInterviews.length > 0 && (
                    <div className="mt-1 space-y-1">
                      {dayInterviews.slice(0, 2).map((interview) => (
                        <div
                          key={interview.id}
                          className="text-xs bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded truncate"
                          title={`${interview.jobTitle} - ${formatTime(interview.scheduledAt)}`}
                        >
                          {formatTime(interview.scheduledAt)}
                        </div>
                      ))}
                      {dayInterviews.length > 2 && (
                        <div className="text-xs text-indigo-600 font-medium">
                          +{dayInterviews.length - 2} more
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Scheduled Interviews List */}
      {allInterviews.length > 0 ? (
        <div className="mt-6 border-t border-slate-200 pt-6">
          <h4 className="text-sm font-semibold text-slate-900 mb-4">Upcoming Interviews</h4>
          <div className="space-y-3">
            {allInterviews
              .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
              .map((interview) => (
                <div
                  key={interview.id}
                  className="flex items-center gap-3 p-3 bg-indigo-50 rounded-lg border border-indigo-100"
                >
                  <div className="w-10 h-10 rounded-lg bg-indigo-100 flex items-center justify-center">
                    <Calendar className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{interview.jobTitle}</p>
                    <p className="text-xs text-slate-500">{interview.companyName}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-medium text-indigo-600">
                      {new Date(interview.scheduledAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatTime(interview.scheduledAt)} · {formatInterviewType(interview.type)}
                    </p>
                  </div>
                </div>
              ))}
          </div>
        </div>
      ) : (
        <div className="mt-6 border-t border-slate-200 pt-6 text-center">
          <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3">
            <Calendar className="w-6 h-6 text-slate-400" />
          </div>
          <p className="text-sm text-slate-500">No scheduled interviews</p>
          <p className="text-xs text-slate-400 mt-1">
            Interviews will appear here when scheduled
          </p>
        </div>
      )}
    </div>
  );
}

export default function PortalDashboardPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"active" | "past" | "calendar">("active");
  const [resendingEmail, setResendingEmail] = useState(false);
  const [emailResendMessage, setEmailResendMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const logoutRef = useRef<HTMLDivElement>(null);

  // Close logout popup when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (logoutRef.current && !logoutRef.current.contains(event.target as Node)) {
        setShowLogoutConfirm(false);
      }
    };
    if (showLogoutConfirm) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showLogoutConfirm]);

  const { data, isLoading, error } = useSWR<{ success: boolean; data: UserData }>(
    "/api/portal/auth/me",
    fetcher
  );

  useEffect(() => {
    if (error) {
      router.push("/portal/login");
    }
  }, [error, router]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    await fetch("/api/portal/auth/logout", { method: "POST" });
    router.push("/portal/login");
    router.refresh();
  };

  const handleResendVerification = async () => {
    setResendingEmail(true);
    setEmailResendMessage(null);
    try {
      const response = await fetch("/api/portal/auth/resend-verification", { method: "POST" });
      const result = await response.json();
      if (result.success) {
        setEmailResendMessage({ type: "success", text: "Verification email sent! Check your inbox." });
      } else {
        setEmailResendMessage({ type: "error", text: result.error || "Failed to send verification email" });
      }
    } catch {
      setEmailResendMessage({ type: "error", text: "Failed to send verification email" });
    } finally {
      setResendingEmail(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <Loader2 className="w-10 h-10 animate-spin text-primary mx-auto" />
          <p className="mt-4 text-slate-600">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  if (!data?.data) {
    return null;
  }

  const user = data.data;
  const applications = user.applications || [];

  const activeApplications = applications.filter(
    (a) => !["REJECTED", "WITHDRAWN", "HIRED", "HIRED_ELSEWHERE"].includes(a.status)
  );
  const completedApplications = applications.filter((a) =>
    ["REJECTED", "WITHDRAWN", "HIRED", "HIRED_ELSEWHERE"].includes(a.status)
  );

  // Count scheduled interviews across all applications
  const scheduledInterviews = applications.flatMap((a) => a.interviews || []);
  const scheduledInterviewCount = scheduledInterviews.length;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Link href="/portal" className="flex items-center">
              <img
                src="/SM_Logo.png"
                alt="SecureMax"
                className="h-9 w-auto"
              />
            </Link>

            {/* Navigation */}
            <nav className="hidden md:flex items-center gap-1">
              <Link
                href="/portal"
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-primary bg-primary/5 rounded-lg"
              >
                <LayoutDashboard className="w-4 h-4" />
                Dashboard
              </Link>
              <Link
                href="/portal/my-profile"
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <Users className="w-4 h-4" />
                My Profile
              </Link>
              <Link
                href="/portal/jobs"
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <Briefcase className="w-4 h-4" />
                Browse Jobs
              </Link>
            </nav>

            {/* User Menu */}
            <div className="flex items-center gap-2">
              <Link
                href="/portal/profile"
                className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                title="Settings"
              >
                <Settings className="w-5 h-5" />
              </Link>
              <div ref={logoutRef} className="relative">
                <button
                  onClick={() => setShowLogoutConfirm(!showLogoutConfirm)}
                  className={clsx(
                    "flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors",
                    showLogoutConfirm
                      ? "text-red-600 bg-red-50"
                      : "text-slate-600 hover:text-red-600 hover:bg-red-50"
                  )}
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Logout</span>
                </button>

                {/* Logout Confirmation Popup */}
                <div
                  className={clsx(
                    "absolute right-0 top-full mt-2 w-64 bg-white rounded-xl shadow-lg border border-slate-200 p-4 z-50 transition-all duration-200 origin-top-right",
                    showLogoutConfirm
                      ? "opacity-100 scale-100 translate-y-0"
                      : "opacity-0 scale-95 -translate-y-2 pointer-events-none"
                  )}
                >
                  <p className="text-sm text-slate-700 mb-3">Are you sure you want to logout?</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowLogoutConfirm(false)}
                      className="flex-1 px-3 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleLogout}
                      disabled={isLoggingOut}
                      className="flex-1 px-3 py-2 text-sm font-medium text-white bg-red-500 hover:bg-red-600 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
                    >
                      {isLoggingOut ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Logging out...</span>
                        </>
                      ) : (
                        "Logout"
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Welcome Section */}
        <div className="mb-8">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                Welcome back, {user.fullName.split(" ")[0]}
              </h1>
              <p className="text-slate-600 mt-1">
                Track and manage your job applications
              </p>
            </div>
            <Link
              href="/portal/jobs"
              className="hidden sm:flex items-center gap-2 px-4 py-2.5 bg-primary text-white font-medium rounded-lg hover:bg-primary-hover transition-colors"
            >
              <Search className="w-4 h-4" />
              Find Jobs
            </Link>
          </div>

          {/* Email verification banner */}
          {!user.isEmailVerified && (
            <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-lg flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <div className="flex items-center gap-3 flex-1">
                <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                  <Mail className="w-5 h-5 text-amber-600" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-amber-800">Verify your email</p>
                  <p className="text-sm text-amber-600">
                    Please verify your email address to receive application updates.
                  </p>
                  {emailResendMessage && (
                    <p className={clsx(
                      "text-sm mt-1",
                      emailResendMessage.type === "success" ? "text-green-600" : "text-red-600"
                    )}>
                      {emailResendMessage.text}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={handleResendVerification}
                disabled={resendingEmail}
                className="px-4 py-2 text-sm font-medium text-amber-700 hover:text-amber-800 hover:bg-amber-100 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {resendingEmail && <Loader2 className="w-4 h-4 animate-spin" />}
                {resendingEmail ? "Sending..." : "Resend"}
              </button>
            </div>
          )}
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center">
                <FileText className="w-5 h-5 text-slate-600" />
              </div>
            </div>
            <div className="text-2xl font-bold text-slate-900">{applications.length}</div>
            <div className="text-sm text-slate-500">Total Applications</div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Clock className="w-5 h-5 text-primary" />
              </div>
            </div>
            <div className="text-2xl font-bold text-primary">{activeApplications.length}</div>
            <div className="text-sm text-slate-500">In Review</div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-lg bg-indigo-100 flex items-center justify-center">
                <Calendar className="w-5 h-5 text-indigo-600" />
              </div>
            </div>
            <div className="text-2xl font-bold text-indigo-600">{scheduledInterviewCount}</div>
            <div className="text-sm text-slate-500">Scheduled Interviews</div>
          </div>
        </div>

        {/* Empty State */}
        {applications.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
              <Briefcase className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-2">No applications yet</h3>
            <p className="text-slate-600 mb-6 max-w-md mx-auto">
              Start your journey by exploring open positions and applying to roles that match your skills.
            </p>
            <Link
              href="/portal/jobs"
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white font-semibold rounded-lg hover:bg-primary-hover transition-colors"
            >
              <Search className="w-5 h-5" />
              Browse Open Positions
            </Link>
          </div>
        )}

        {/* Applications */}
        {applications.length > 0 && (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            {/* Tabs */}
            <div className="border-b border-slate-200 px-6">
              <div className="flex gap-6">
                <button
                  onClick={() => setActiveTab("active")}
                  className={clsx(
                    "py-4 text-sm font-medium border-b-2 transition-colors",
                    activeTab === "active"
                      ? "border-primary text-primary"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  )}
                >
                  Active ({activeApplications.length})
                </button>
                <button
                  onClick={() => setActiveTab("past")}
                  className={clsx(
                    "py-4 text-sm font-medium border-b-2 transition-colors",
                    activeTab === "past"
                      ? "border-primary text-primary"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  )}
                >
                  Past ({completedApplications.length})
                </button>
                <button
                  onClick={() => setActiveTab("calendar")}
                  className={clsx(
                    "py-4 text-sm font-medium border-b-2 transition-colors flex items-center gap-2",
                    activeTab === "calendar"
                      ? "border-primary text-primary"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  )}
                >
                  <Calendar className="w-4 h-4" />
                  Calendar
                </button>
              </div>
            </div>

            {/* Content based on active tab */}
            {activeTab === "calendar" ? (
              <CalendarView applications={applications} />
            ) : (
              <div className="divide-y divide-slate-100">
                {(activeTab === "active" ? activeApplications : completedApplications).length === 0 ? (
                  <div className="p-12 text-center">
                    <p className="text-slate-500">
                      {activeTab === "active"
                        ? "No active applications"
                        : "No past applications"}
                    </p>
                  </div>
                ) : (
                  (activeTab === "active" ? activeApplications : completedApplications).map((app) => {
                    return (
                      <div
                        key={app.id}
                        className="p-6 hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center gap-4">
                          {/* Company Logo */}
                          <div className="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center flex-shrink-0 border border-slate-200">
                            {app.job.company.logoUrl ? (
                              <img
                                src={app.job.company.logoUrl}
                                alt={app.job.company.name}
                                className="w-10 h-10 rounded-lg object-contain"
                              />
                            ) : (
                              <Building2 className="w-6 h-6 text-slate-400" />
                            )}
                          </div>

                          {/* Job Details */}
                          <div className="flex-1 min-w-0">
                            <h3 className="font-semibold text-slate-900">{app.job.title}</h3>
                            <p className="text-sm text-slate-600 mt-0.5">{app.job.company.name}</p>

                            {/* Meta info */}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-2">
                              {app.job.location && (
                                <span className="flex items-center gap-1 text-sm text-slate-500">
                                  <MapPin className="w-4 h-4" />
                                  {app.job.location}
                                </span>
                              )}
                              {app.job.employmentType && (
                                <span className="flex items-center gap-1 text-sm text-slate-500">
                                  <Briefcase className="w-4 h-4" />
                                  {formatEmploymentType(app.job.employmentType)}
                                </span>
                              )}
                              <span className="flex items-center gap-1 text-sm text-slate-400">
                                <Clock className="w-4 h-4" />
                                Applied {getRelativeTime(app.appliedAt)}
                              </span>
                            </div>

                            {/* Timeline on mobile */}
                            <div className="sm:hidden mt-3">
                              <ApplicationTimeline status={app.status} />
                            </div>
                          </div>

                          {/* Timeline on larger screens - centered vertically */}
                          <div className="hidden sm:block flex-shrink-0">
                            <ApplicationTimeline status={app.status} />
                          </div>

                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <img src="/SM_Logo.png" alt="SecureMax" className="h-6 w-auto" />
              <span>&copy; {new Date().getFullYear()} SecureMax. All rights reserved.</span>
            </div>
            <div className="flex items-center gap-6 text-sm text-slate-500">
              <Link href="/privacy" className="hover:text-primary transition-colors">
                Privacy
              </Link>
              <Link href="/terms" className="hover:text-primary transition-colors">
                Terms
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
