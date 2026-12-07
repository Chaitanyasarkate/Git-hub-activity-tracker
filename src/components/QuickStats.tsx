"use client";

import React from "react";
import {
  FolderGit2,
  GitCommitHorizontal,
  GitPullRequest,
  Star,
} from "lucide-react";
import type { ActivityStats } from "@/types/github";

interface QuickStatsProps {
  stats: ActivityStats;
}

export function QuickStats({ stats }: QuickStatsProps) {
  const pushEventsCount =
    stats.distribution.find((d) => d.category === "push")?.count ?? 0;

  const cards = [
    {
      label: "Total Commits",
      value: stats.totalCommits,
      subtext: `across ${pushEventsCount} push ${pushEventsCount === 1 ? "event" : "events"}`,
      icon: GitCommitHorizontal,
      accent: "text-emerald-600",
      bgAccent: "bg-emerald-50 border-emerald-200",
    },
    {
      label: "Open Pull Requests",
      value: stats.openPrs,
      subtext: `${stats.mergedPrs} merged · ${stats.closedPrs} closed`,
      icon: GitPullRequest,
      accent: "text-violet-600",
      bgAccent: "bg-violet-50 border-violet-200",
    },
    {
      label: "Starred Repos",
      value: stats.starredRepos,
      subtext: `in last ${stats.totalEvents} public events`,
      icon: Star,
      accent: "text-amber-600",
      bgAccent: "bg-amber-50 border-amber-200",
    },
    {
      label: "Active Repositories",
      value: stats.activeRepos,
      subtext:
        stats.activeRepoNames.slice(0, 2).join(", ") || "no repository activity",
      icon: FolderGit2,
      accent: "text-cyan-600",
      bgAccent: "bg-cyan-50 border-cyan-200",
    },
  ];

  return (
    <section aria-label="Quick stats" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                {card.label}
              </span>
              <div className={`rounded-xl border p-2 ${card.bgAccent}`}>
                <Icon className={`h-4 w-4 ${card.accent}`} />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-bold tracking-tight text-slate-900">
                {card.value.toLocaleString()}
              </span>
            </div>
            <p
              className="mt-1.5 truncate text-xs text-slate-500"
              title={card.subtext}
            >
              {card.subtext}
            </p>
          </div>
        );
      })}
    </section>
  );
}
