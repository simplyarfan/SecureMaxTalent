"use client";

import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

interface RecruiterMetric {
  recruiter: { fullName: string };
  metrics: { jobsCreated: number; candidatesAdded: number; hires: number };
}

/** Applications by status, as a donut chart. */
export function StatusPieChart({ byStatus }: { byStatus: Record<string, number> }) {
  const overviewMetrics = { applications: { byStatus } };
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          isAnimationActive={false}
          data={Object.entries(overviewMetrics.applications.byStatus)
            .filter(([, count]) => count > 0)
            .map(([status, count]) => ({
              name: status.replace("_", " ").toLowerCase(),
              value: count,
            }))}
          cx="50%"
          cy="50%"
          innerRadius={60}
          outerRadius={100}
          paddingAngle={2}
          dataKey="value"
          label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
          labelLine={false}
        >
          {Object.entries(overviewMetrics.applications.byStatus)
            .filter(([, count]) => count > 0)
            .map((_, index) => (
              <Cell
                key={`cell-${index}`}
                fill={[
                  "#3B82F6",
                  "#8B5CF6",
                  "#EC4899",
                  "#F59E0B",
                  "#10B981",
                  "#EF4444",
                  "#6366F1",
                ][index % 7]}
              />
            ))}
        </Pie>
        <Tooltip
          formatter={(value: number) => [value, "Count"]}
          contentStyle={{
            backgroundColor: "white",
            border: "1px solid #E5E7EB",
            borderRadius: "8px",
          }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

/** Jobs created, candidates added and hires per recruiter. */
export function TeamBarChart({ recruiters }: { recruiters: RecruiterMetric[] }) {
  const recruiterMetrics = recruiters;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={recruiterMetrics.map((item) => ({
          name: item.recruiter.fullName.split(" ")[0],
          "Jobs Created": item.metrics.jobsCreated,
          "Candidates Added": item.metrics.candidatesAdded,
          "Hires": item.metrics.hires,
        }))}
        margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
        <XAxis
          dataKey="name"
          tick={{ fontSize: 12, fill: "#6B7280" }}
          axisLine={{ stroke: "#E5E7EB" }}
        />
        <YAxis
          tick={{ fontSize: 12, fill: "#6B7280" }}
          axisLine={{ stroke: "#E5E7EB" }}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: "white",
            border: "1px solid #E5E7EB",
            borderRadius: "8px",
          }}
        />
        <Legend />
        <Bar isAnimationActive={false} dataKey="Jobs Created" fill="#3B82F6" radius={[4, 4, 0, 0]} />
        <Bar isAnimationActive={false} dataKey="Candidates Added" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
        <Bar isAnimationActive={false} dataKey="Hires" fill="#10B981" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
