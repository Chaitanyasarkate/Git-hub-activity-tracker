"use client";

import React, { useState } from "react";
import { BarChart3, PieChart as PieChartIcon } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ActivityStats, EventCategory } from "@/types/github";

interface ActivityChartProps {
  stats: ActivityStats;
}

const CATEGORY_COLORS: Record<EventCategory, string> = {
  push: "#10b981", // emerald-500
  pull_request: "#8b5cf6", // violet-500
  issues: "#f43f5e", // rose-500
  watch: "#f59e0b", // amber-500
  lifecycle: "#06b6d4", // cyan-500
  other: "#64748b", // slate-500
};

export function ActivityChart({ stats }: ActivityChartProps) {
  const [chartType, setChartType] = useState<"bar" | "pie">("bar");
  const nonEmptyData = stats.distribution.filter((d) => d.count > 0);
  const chartData = chartType === "pie" ? nonEmptyData : stats.distribution;

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Activity Distribution
          </h2>
          <p className="text-xs text-slate-500">
            Breakdown across last {stats.totalEvents} events
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setChartType("bar")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              chartType === "bar"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Bar</span>
          </button>
          <button
            type="button"
            onClick={() => setChartType("pie")}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              chartType === "pie"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <PieChartIcon className="h-3.5 w-3.5" />
            <span>Donut</span>
          </button>
        </div>
      </div>

      {stats.totalEvents === 0 ? (
        <div className="flex flex-1 items-center justify-center py-12 text-xs text-slate-500">
          No public events available to chart.
        </div>
      ) : (
        <>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartType === "bar" ? (
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 8, left: -20, bottom: 8 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#e2e8f0"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#475569", fontSize: 11 }}
                    axisLine={{ stroke: "#cbd5e1" }}
                    tickLine={false}
                    interval={0}
                    angle={-18}
                    textAnchor="end"
                    height={52}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#475569", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(15, 23, 42, 0.04)" }}
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#cbd5e1",
                      borderRadius: "12px",
                      fontSize: "12px",
                      color: "#0f172a",
                    }}
                    formatter={(value: number) => [`${value} events`, "Count"]}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={44}>
                    {chartData.map((entry) => (
                      <Cell
                        key={entry.category}
                        fill={CATEGORY_COLORS[entry.category]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              ) : (
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="count"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {chartData.map((entry) => (
                      <Cell
                        key={entry.category}
                        fill={CATEGORY_COLORS[entry.category]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#cbd5e1",
                      borderRadius: "12px",
                      fontSize: "12px",
                      color: "#0f172a",
                    }}
                    formatter={(value: number, name: string) => [
                      `${value} events`,
                      name,
                    ]}
                  />
                </PieChart>
              )}
            </ResponsiveContainer>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-200 pt-4 text-xs">
            {stats.distribution.map((item) => (
              <div
                key={item.category}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-white px-2.5 py-1.5"
              >
                <div className="flex items-center gap-2 truncate">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: CATEGORY_COLORS[item.category] }}
                  />
                  <span className="truncate text-slate-700">{item.label}</span>
                </div>
                <span className="font-mono text-slate-600">
                  {item.count}{" "}
                  <span className="text-[10px] text-slate-400">
                    ({item.percentage}%)
                  </span>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
