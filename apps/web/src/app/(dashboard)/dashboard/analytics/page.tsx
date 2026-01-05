"use client";

import { useState } from "react";
import { clsx } from "clsx";
import useSWR from "swr";
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Users,
  Briefcase,
  Calendar,
  Target,
  PieChart,
  Activity,
  FileText,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import { AnalyticsPageSkeleton } from "@/components/ui/Skeleton";

interface AnalyticsResponse {
  success: boolean;
  data: AnalyticsData;
  error?: string;
}

interface AnalyticsData {
  overview: {
    totalJobs: number;
    activeJobs: number;
    totalCandidates: number;
    totalApplications: number;
    hiredCandidates: number;
    upcomingInterviews: number;
    conversionRate: number;
  };
  trends: {
    candidatesLast30Days: number;
    candidateTrend: number;
    applicationsLast30Days: number;
    hiredLast30Days: number;
  };
  pipeline: { name: string; value: number }[];
  departments: { name: string; value: number }[];
  topJobs: { jobId: string; title: string; applications: number }[];
}

const sidebarNavigation = [
  { name: "Overview", icon: BarChart3, id: "overview" },
  { name: "Hiring Metrics", icon: Target, id: "hiring" },
  { name: "Pipeline", icon: Activity, id: "pipeline" },
  { name: "Sources", icon: PieChart, id: "sources" },
  { name: "Reports", icon: FileText, id: "reports" },
];

const statusColors: Record<string, string> = {
  NEW: "#3B82F6",
  SCREENING: "#8B5CF6",
  INTERVIEW: "#F59E0B",
  OFFER: "#10B981",
  HIRED: "#059669",
  REJECTED: "#EF4444",
  WITHDRAWN: "#6B7280",
};

export default function AnalyticsPage() {
  const [activeSection, setActiveSection] = useState("overview");

  // SWR for instant data fetching with caching
  const { data: analyticsData } = useSWR<AnalyticsResponse>("/api/analytics", {
    revalidateOnFocus: true,
    dedupingInterval: 2000,
  });

  const data = analyticsData?.success ? analyticsData.data : null;

  if (!analyticsData) {
    return <AnalyticsPageSkeleton />;
  }

  if (!data) {
    return (
      <div className="flex items-center justify-center min-h-[calc(100vh-56px)]">
        <p className="text-[#6B7280]">Failed to load analytics data</p>
      </div>
    );
  }

  const totalPipelineValue = data.pipeline.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="flex min-h-[calc(100vh-56px)]">
      {/* Sidebar */}
      <aside className="w-56 border-r border-[#E5E7EB] bg-[#F9FAFB] p-4">
        <h2 className="text-xs font-semibold text-[#6B7280] uppercase tracking-wider mb-3">
          Analytics
        </h2>
        <nav className="space-y-1">
          {sidebarNavigation.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveSection(item.id)}
              className={clsx(
                "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                activeSection === item.id
                  ? "bg-white text-[#1F2937] shadow-sm"
                  : "text-[#6B7280] hover:bg-white hover:text-[#1F2937]"
              )}
            >
              <item.icon className="w-4 h-4" />
              {item.name}
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 bg-white overflow-y-auto">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-xl font-semibold text-[#1F2937] mb-6">
            {sidebarNavigation.find((n) => n.id === activeSection)?.name || "Analytics"}
          </h1>

          {/* Overview Section */}
          {activeSection === "overview" && (
            <div className="space-y-6">
              {/* Metric Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <MetricCard
                  title="Total Candidates"
                  value={data.overview.totalCandidates}
                  trend={data.trends.candidateTrend}
                  subtitle={`${data.trends.candidatesLast30Days} new this month`}
                  icon={Users}
                  color="#3B82F6"
                />
                <MetricCard
                  title="Active Jobs"
                  value={data.overview.activeJobs}
                  subtitle={`${data.overview.totalJobs} total jobs`}
                  icon={Briefcase}
                  color="#10B981"
                />
                <MetricCard
                  title="Applications"
                  value={data.overview.totalApplications}
                  subtitle={`${data.trends.applicationsLast30Days} this month`}
                  icon={FileText}
                  color="#8B5CF6"
                />
                <MetricCard
                  title="Hired"
                  value={data.overview.hiredCandidates}
                  subtitle={`${data.overview.conversionRate}% conversion rate`}
                  icon={Target}
                  color="#059669"
                />
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Pipeline Chart */}
                <div className="border border-[#E5E7EB] rounded-lg p-6">
                  <h3 className="text-sm font-semibold text-[#1F2937] mb-4">Pipeline Overview</h3>
                  <div className="space-y-3">
                    {data.pipeline.map((item) => (
                      <div key={item.name}>
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="text-[#6B7280]">{item.name}</span>
                          <span className="font-medium text-[#1F2937]">{item.value}</span>
                        </div>
                        <div className="h-2 bg-[#E5E7EB] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${totalPipelineValue > 0 ? (item.value / totalPipelineValue) * 100 : 0}%`,
                              backgroundColor: statusColors[item.name] || "#6B7280",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Top Jobs */}
                <div className="border border-[#E5E7EB] rounded-lg p-6">
                  <h3 className="text-sm font-semibold text-[#1F2937] mb-4">Top Jobs by Applications</h3>
                  {data.topJobs.length === 0 ? (
                    <p className="text-sm text-[#6B7280]">No job data available</p>
                  ) : (
                    <div className="space-y-3">
                      {data.topJobs.map((job, idx) => (
                        <div
                          key={job.jobId}
                          className="flex items-center gap-3 p-3 rounded-lg bg-[#F9FAFB]"
                        >
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary">
                            {idx + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-[#1F2937] truncate">{job.title}</p>
                            <p className="text-xs text-[#6B7280]">
                              {job.applications} application{job.applications !== 1 ? "s" : ""}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Department Distribution */}
              <div className="border border-[#E5E7EB] rounded-lg p-6">
                <h3 className="text-sm font-semibold text-[#1F2937] mb-4">Jobs by Department</h3>
                <div className="flex flex-wrap gap-3">
                  {data.departments.map((dept) => (
                    <div
                      key={dept.name}
                      className="px-4 py-2 bg-[#F3F4F6] rounded-lg"
                    >
                      <span className="text-sm font-medium text-[#1F2937]">{dept.name}</span>
                      <span className="ml-2 text-sm text-[#6B7280]">{dept.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Hiring Metrics Section */}
          {activeSection === "hiring" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <MetricCard
                  title="Hired This Month"
                  value={data.trends.hiredLast30Days}
                  icon={Target}
                  color="#059669"
                />
                <MetricCard
                  title="Conversion Rate"
                  value={`${data.overview.conversionRate}%`}
                  subtitle="Applications to Hired"
                  icon={TrendingUp}
                  color="#3B82F6"
                />
                <MetricCard
                  title="Upcoming Interviews"
                  value={data.overview.upcomingInterviews}
                  icon={Calendar}
                  color="#F59E0B"
                />
              </div>
              <div className="border border-[#E5E7EB] rounded-lg p-6">
                <h3 className="text-sm font-semibold text-[#1F2937] mb-4">Hiring Funnel</h3>
                <div className="space-y-4">
                  {["NEW", "SCREENING", "INTERVIEW", "OFFER", "HIRED"].map((status) => {
                    const item = data.pipeline.find((p) => p.name === status);
                    const value = item?.value || 0;
                    return (
                      <div key={status} className="flex items-center gap-4">
                        <div className="w-24 text-sm text-[#6B7280]">{status}</div>
                        <div className="flex-1 h-8 bg-[#E5E7EB] rounded-lg overflow-hidden">
                          <div
                            className="h-full rounded-lg flex items-center px-3"
                            style={{
                              width: `${totalPipelineValue > 0 ? Math.max((value / totalPipelineValue) * 100, 5) : 5}%`,
                              backgroundColor: statusColors[status],
                            }}
                          >
                            <span className="text-xs font-medium text-white">{value}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Pipeline Section */}
          {activeSection === "pipeline" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {data.pipeline.map((item) => (
                  <div
                    key={item.name}
                    className="border border-[#E5E7EB] rounded-lg p-4"
                  >
                    <div
                      className="w-3 h-3 rounded-full mb-2"
                      style={{ backgroundColor: statusColors[item.name] || "#6B7280" }}
                    />
                    <p className="text-2xl font-semibold text-[#1F2937]">{item.value}</p>
                    <p className="text-sm text-[#6B7280]">{item.name}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sources Section */}
          {activeSection === "sources" && (
            <div className="border border-[#E5E7EB] rounded-lg p-6">
              <h3 className="text-sm font-semibold text-[#1F2937] mb-4">Candidate Sources</h3>
              <p className="text-sm text-[#6B7280]">
                Source tracking coming soon. This feature will show where your candidates come from.
              </p>
            </div>
          )}

          {/* Reports Section */}
          {activeSection === "reports" && (
            <div className="border border-[#E5E7EB] rounded-lg p-6">
              <h3 className="text-sm font-semibold text-[#1F2937] mb-4">Custom Reports</h3>
              <p className="text-sm text-[#6B7280]">
                Custom report generation coming soon. Create and export detailed hiring reports.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

// Metric Card Component
function MetricCard({
  title,
  value,
  trend,
  subtitle,
  icon: Icon,
  color,
}: {
  title: string;
  value: number | string;
  trend?: number;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  color: string;
}) {
  return (
    <div className="border border-[#E5E7EB] rounded-lg p-4">
      <div className="flex items-start justify-between mb-2">
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center"
          style={{ backgroundColor: `${color}20` }}
        >
          <Icon className="w-5 h-5" style={{ color }} />
        </div>
        {trend !== undefined && (
          <div
            className={clsx(
              "flex items-center gap-1 text-xs font-medium",
              trend >= 0 ? "text-[#059669]" : "text-[#DC2626]"
            )}
          >
            {trend >= 0 ? (
              <ArrowUpRight className="w-3 h-3" />
            ) : (
              <ArrowDownRight className="w-3 h-3" />
            )}
            {Math.abs(trend)}%
          </div>
        )}
      </div>
      <p className="text-2xl font-semibold text-[#1F2937]">{value}</p>
      <p className="text-sm text-[#6B7280] mt-1">{title}</p>
      {subtitle && <p className="text-xs text-[#9CA3AF] mt-0.5">{subtitle}</p>}
    </div>
  );
}
