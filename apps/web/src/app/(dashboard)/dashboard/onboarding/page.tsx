"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import useSWR from "swr";
import {
  Users,
  FileText,
  ClipboardList,
  FileSpreadsheet,
  Settings,
  ChevronDown,
  Search,
  UserPlus,
  Loader2,
} from "lucide-react";

// Sidebar navigation
const sidebarNav = [
  { name: "New-Hires", href: "/dashboard/onboarding", icon: Users },
  { name: "Content", href: "/dashboard/onboarding/content", icon: FileText },
  { name: "Activities", href: "/dashboard/onboarding/activities", icon: ClipboardList, indent: true },
  { name: "Forms", href: "/dashboard/onboarding/forms", icon: FileSpreadsheet, indent: true },
  { name: "Settings", href: "/dashboard/onboarding/settings", icon: Settings },
];

// Types
interface Employee {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  jobTitle?: string;
  department?: string;
  startDate?: string;
  onboardingStatus: "PENDING" | "IN_PROGRESS" | "COMPLETED";
  onboardingProgress: number;
  createdAt: string;
  job?: {
    title: string;
    location: string;
  };
  manager?: {
    fullName: string;
    avatarUrl?: string;
  };
}

const fetcher = (url: string) => fetch(url).then((res) => res.json());

// Avatar color based on name
const getAvatarColor = (name: string) => {
  const colors = [
    "bg-[#F472B6]",
    "bg-[#60A5FA]",
    "bg-[#34D399]",
    "bg-[#A78BFA]",
    "bg-[#FB923C]",
    "bg-[#F87171]",
    "bg-[#818CF8]",
  ];
  const index = name.charCodeAt(0) % colors.length;
  return colors[index];
};

const getInitials = (name: string) => {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
};

export default function OnboardingPage() {
  const pathname = usePathname();
  const [activeTab, setActiveTab] = useState<"withDate" | "withoutDate">("withDate");
  const [searchQuery, setSearchQuery] = useState("");

  // Fetch employees in onboarding
  const { data, isLoading } = useSWR<{ success: boolean; data: Employee[] }>(
    "/api/employees?status=onboarding",
    fetcher
  );

  const employees = data?.data || [];

  const filteredEmployees = employees.filter((emp) => {
    if (searchQuery && !emp.fullName.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    if (activeTab === "withDate" && emp.startDate) {
      return true;
    }
    if (activeTab === "withoutDate" && !emp.startDate) {
      return true;
    }
    return activeTab === "withDate";
  });

  const withStartDate = employees.filter((e) => e.startDate).length;
  const withoutStartDate = employees.filter((e) => !e.startDate).length;

  return (
    <div className="flex min-h-[calc(100vh-56px)]">
      {/* Left Sidebar */}
      <div className="w-48 bg-white border-r border-[#E5E7EB] p-4">
        <nav className="space-y-1">
          {sidebarNav.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                className={clsx(
                  "flex items-center gap-2 px-3 py-2 text-sm rounded-md transition-colors",
                  item.indent && "ml-4",
                  isActive
                    ? "text-primary font-medium"
                    : "text-[#6B7280] hover:text-[#1F2937] hover:bg-[#F3F4F6]"
                )}
              >
                <item.icon className="w-4 h-4" />
                {item.name}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-6">
        {/* Header */}
        <h1 className="text-xl font-semibold text-[#1F2937] mb-6">New Hires</h1>

        {/* Filters Row */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <button className="flex items-center gap-2 px-3 py-2 text-sm border border-[#E5E7EB] rounded-md hover:bg-[#F3F4F6]">
              Status
              <ChevronDown className="w-4 h-4" />
            </button>
            <button className="px-3 py-2 text-sm text-primary bg-primary/10 rounded-md font-medium">
              More+
            </button>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by new hire name"
              className="w-64 h-9 pl-9 pr-3 rounded-md border border-[#E5E7EB] text-sm placeholder:text-[#9CA3AF] focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center border-b border-[#E5E7EB] mb-4">
          <button
            onClick={() => setActiveTab("withDate")}
            className={clsx(
              "px-4 py-3 text-sm font-medium border-b-2 transition-colors",
              activeTab === "withDate"
                ? "border-primary text-[#1F2937]"
                : "border-transparent text-[#6B7280] hover:text-[#1F2937]"
            )}
          >
            New hires {withStartDate > 0 && `(${withStartDate})`}
          </button>
          <button
            onClick={() => setActiveTab("withoutDate")}
            className={clsx(
              "px-4 py-3 text-sm font-medium border-b-2 transition-colors",
              activeTab === "withoutDate"
                ? "border-primary text-[#1F2937]"
                : "border-transparent text-[#6B7280] hover:text-[#1F2937]"
            )}
          >
            New hires without start date {withoutStartDate > 0 && `(${withoutStartDate})`}
          </button>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <span className="ml-2 text-sm text-[#6B7280]">Loading new hires...</span>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && filteredEmployees.length === 0 && (
          <div className="bg-white border border-[#E5E7EB] rounded-lg p-12 text-center">
            <div className="w-16 h-16 bg-[#F3F4F6] rounded-full flex items-center justify-center mx-auto mb-4">
              <UserPlus className="w-8 h-8 text-[#9CA3AF]" />
            </div>
            <h3 className="text-lg font-medium text-[#1F2937] mb-2">No new hires yet</h3>
            <p className="text-sm text-[#6B7280] max-w-md mx-auto">
              When candidates are hired and moved to onboarding, they will appear here.
              Mark an applicant as &quot;Hired&quot; and click &quot;Move to Onboarding&quot; to get started.
            </p>
          </div>
        )}

        {/* Table */}
        {!isLoading && filteredEmployees.length > 0 && (
          <div className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
                  <th className="text-left px-4 py-3 text-xs font-medium text-[#6B7280] uppercase tracking-wider">
                    New hire
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[#6B7280] uppercase tracking-wider">
                    Added
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[#6B7280] uppercase tracking-wider">
                    Start date
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[#6B7280] uppercase tracking-wider">
                    Job
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[#6B7280] uppercase tracking-wider">
                    Manager
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[#6B7280] uppercase tracking-wider">
                    Progress
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((emp) => (
                  <tr
                    key={emp.id}
                    className="border-b border-[#E5E7EB] hover:bg-[#F9FAFB] cursor-pointer"
                  >
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={clsx(
                            "w-8 h-8 rounded-full text-white flex items-center justify-center text-xs font-semibold",
                            getAvatarColor(emp.fullName)
                          )}
                        >
                          {getInitials(emp.fullName)}
                        </div>
                        <div>
                          <span className="text-sm font-medium text-[#1F2937]">
                            {emp.fullName}
                          </span>
                          <p className="text-xs text-[#6B7280]">{emp.employeeId}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-sm text-[#6B7280]">
                      {new Date(emp.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-4 text-sm text-[#6B7280]">
                      {emp.startDate
                        ? new Date(emp.startDate).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })
                        : "—"}
                    </td>
                    <td className="px-4 py-4">
                      {emp.job ? (
                        <div>
                          <p className="text-sm text-[#1F2937]">{emp.job.title}</p>
                          {emp.job.location && (
                            <p className="text-xs text-[#6B7280]">{emp.job.location}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-sm text-[#6B7280]">{emp.jobTitle || "—"}</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      {emp.manager ? (
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-[#6366F1] text-white flex items-center justify-center text-[10px] font-semibold">
                            {getInitials(emp.manager.fullName)}
                          </div>
                          <span className="text-sm text-[#6B7280]">{emp.manager.fullName}</span>
                        </div>
                      ) : (
                        <span className="text-sm text-[#9CA3AF]">Not assigned</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-2 bg-[#E5E7EB] rounded-full overflow-hidden">
                          <div
                            className={clsx(
                              "h-full rounded-full",
                              emp.onboardingProgress > 0 ? "bg-primary" : "bg-[#E5E7EB]"
                            )}
                            style={{ width: `${emp.onboardingProgress}%` }}
                          />
                        </div>
                        <span
                          className={clsx(
                            "text-xs font-medium",
                            emp.onboardingProgress > 0 ? "text-primary" : "text-[#9CA3AF]"
                          )}
                        >
                          {emp.onboardingProgress}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
