"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

interface RecruiterMetric {
  recruiter: { fullName: string };
  metrics: { jobsCreated: number; candidatesAdded: number; hires: number };
}

// Categorical slots 1-3 in fixed order, checked for colour-blind separation.
// Contrast relief comes from the "By person" table that shows the same numbers.
const SERIES = [
  { key: "Jobs", color: "#257de0" },
  { key: "Candidates", color: "#f47230" },
  { key: "Hires", color: "#00b894" },
] as const;

const INK_MUTED = "#6e6e76";
const GRID = "rgba(11,11,15,0.06)";

/** Jobs created, candidates added and hires per teammate. */
export function TeamBarChart({ recruiters }: { recruiters: RecruiterMetric[] }) {
  const data = recruiters.map((item) => ({
    name: item.recruiter.fullName.split(" ")[0],
    Jobs: item.metrics.jobsCreated,
    Candidates: item.metrics.candidatesAdded,
    Hires: item.metrics.hires,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }} barGap={2} barCategoryGap="22%">
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: INK_MUTED }} axisLine={false} tickLine={false} />
        <YAxis
          type="category"
          dataKey="name"
          width={64}
          tick={{ fontSize: 13, fill: "#0b0b0f" }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          cursor={{ fill: "rgba(11,11,15,0.035)" }}
          contentStyle={{
            backgroundColor: "white",
            border: "1px solid rgba(11,11,15,0.08)",
            borderRadius: 12,
            boxShadow: "0 8px 24px -8px rgba(11,11,15,0.18)",
            fontSize: 13,
          }}
          labelStyle={{ color: "#0b0b0f", fontWeight: 600 }}
          itemStyle={{ color: "#0b0b0f" }}
        />
        <Legend
          verticalAlign="top"
          align="left"
          iconType="circle"
          iconSize={8}
          wrapperStyle={{ fontSize: 12.5, paddingBottom: 12 }}
          formatter={(value: string) => <span style={{ color: INK_MUTED }}>{value}</span>}
        />
        {SERIES.map((s) => (
          <Bar key={s.key} isAnimationActive={false} dataKey={s.key} fill={s.color} radius={[0, 4, 4, 0]} maxBarSize={14} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
