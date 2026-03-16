"use client";

import { useUser } from "@/contexts/UserContext";
import { Skeleton } from "@/components/ui/Skeleton";

interface DashboardGreetingProps {
  interviewsToday: number;
  tasksOverdue: number;
  pendingActions?: number;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getFirstName(fullName: string): string {
  return fullName.split(" ")[0];
}

export function DashboardGreeting({ interviewsToday, tasksOverdue, pendingActions = 0 }: DashboardGreetingProps) {
  const { user, isLoading } = useUser();

  if (isLoading) {
    return (
      <div className="mb-6">
        <Skeleton className="h-8 w-72 mb-2" />
        <Skeleton className="h-5 w-96" />
      </div>
    );
  }

  const greeting = getGreeting();
  const firstName = user?.fullName ? getFirstName(user.fullName) : "there";

  // Build summary message
  const summaryParts: string[] = [];
  if (interviewsToday > 0) {
    summaryParts.push(`${interviewsToday} interview${interviewsToday > 1 ? "s" : ""} today`);
  }
  if (tasksOverdue > 0) {
    summaryParts.push(`${tasksOverdue} overdue task${tasksOverdue > 1 ? "s" : ""}`);
  }
  if (pendingActions > 0 && summaryParts.length === 0) {
    summaryParts.push(`${pendingActions} suggested action${pendingActions > 1 ? "s" : ""} to review`);
  }

  const summaryMessage = summaryParts.length > 0
    ? `You have ${summaryParts.join(" and ")}.`
    : "You're all caught up!";

  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold text-[#1F2937]">
        {greeting}, {firstName}!
      </h1>
      <p className="text-[#6B7280] mt-1">
        {summaryMessage}
      </p>
    </div>
  );
}

export function DashboardGreetingSkeleton() {
  return (
    <div className="mb-6">
      <Skeleton className="h-8 w-72 mb-2" />
      <Skeleton className="h-5 w-96" />
    </div>
  );
}
