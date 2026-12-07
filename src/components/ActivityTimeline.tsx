"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  CircleDot,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  GitFork,
  GitMerge,
  GitPullRequest,
  MessageSquare,
  Star,
  Trash2,
} from "lucide-react";
import type { EventCategory, NormalizedEvent } from "@/types/github";
import { formatRelativeTime } from "@/lib/utils/time";

interface ActivityTimelineProps {
  events: NormalizedEvent[];
}

const FILTER_OPTIONS: { value: EventCategory | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "push", label: "Pushes" },
  { value: "pull_request", label: "PRs" },
  { value: "issues", label: "Issues" },
  { value: "watch", label: "Stars" },
  { value: "lifecycle", label: "Branches/Tags" },
  { value: "other", label: "Other" },
];

function getEventPresentation(event: NormalizedEvent) {
  switch (event.kind) {
    case "push":
      return {
        icon: GitCommitHorizontal,
        badge: "Push",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
        iconWrap: "bg-emerald-50 text-emerald-600 border-emerald-200",
      };
    case "pull_request": {
      const isMerged = event.action === "merged";
      const isClosed = event.action === "closed";
      return {
        icon: isMerged ? GitMerge : GitPullRequest,
        badge: `PR ${event.action}`,
        badgeClass: isMerged
          ? "border-purple-200 bg-purple-50 text-purple-700"
          : isClosed
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : "border-violet-200 bg-violet-50 text-violet-700",
        iconWrap: isMerged
          ? "bg-purple-50 text-purple-600 border-purple-200"
          : "bg-violet-50 text-violet-600 border-violet-200",
      };
    }
    case "issues":
      return {
        icon: CircleDot,
        badge: `Issue ${event.action}`,
        badgeClass:
          event.action === "closed"
            ? "border-purple-200 bg-purple-50 text-purple-700"
            : "border-rose-200 bg-rose-50 text-rose-700",
        iconWrap: "bg-rose-50 text-rose-600 border-rose-200",
      };
    case "watch":
      return {
        icon: Star,
        badge: "Starred",
        badgeClass: "border-amber-200 bg-amber-50 text-amber-700",
        iconWrap: "bg-amber-50 text-amber-600 border-amber-200",
      };
    case "create":
      return {
        icon: GitBranch,
        badge: `Create ${event.refType}`,
        badgeClass: "border-cyan-200 bg-cyan-50 text-cyan-700",
        iconWrap: "bg-cyan-50 text-cyan-600 border-cyan-200",
      };
    case "delete":
      return {
        icon: Trash2,
        badge: `Delete ${event.refType}`,
        badgeClass: "border-orange-200 bg-orange-50 text-orange-700",
        iconWrap: "bg-orange-50 text-orange-600 border-orange-200",
      };
    default: {
      const Icon =
        event.eventType === "ForkEvent"
          ? GitFork
          : event.eventType.includes("Comment")
          ? MessageSquare
          : Activity;
      return {
        icon: Icon,
        badge: event.eventType.replace(/Event$/, ""),
        badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
        iconWrap: "bg-slate-100 text-slate-600 border-slate-200",
      };
    }
  }
}

export function ActivityTimeline({ events }: ActivityTimelineProps) {
  const [filter, setFilter] = useState<EventCategory | "all">("all");
  const [repoFilter, setRepoFilter] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const filteredEvents = useMemo(() => {
    const query = repoFilter.trim().toLowerCase();
    return events.filter((event) => {
      if (filter !== "all" && event.category !== filter) return false;
      if (query && !event.repo.name.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [events, filter, repoFilter]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Activity Timeline
          </h2>
          <p className="text-xs text-slate-500">
            Showing {filteredEvents.length} of {events.length} public events
          </p>
        </div>

        <input
          type="text"
          value={repoFilter}
          onChange={(e) => setRepoFilter(e.target.value)}
          placeholder="Filter by repository..."
          aria-label="Filter timeline by repository"
          className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {FILTER_OPTIONS.map((option) => {
          const isActive = filter === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => setFilter(option.value)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                isActive
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/40"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {filteredEvents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 py-12 text-center text-xs text-slate-500">
          {events.length === 0
            ? "This user has no recent public events on GitHub."
            : "No events match the selected filter."}
        </div>
      ) : (
        <ol className="space-y-3">
          {filteredEvents.map((event) => {
            const presentation = getEventPresentation(event);
            const Icon = presentation.icon;
            const isExpanded = Boolean(expandedIds[event.id]);
            const hasCommits =
              event.kind === "push" && event.commits.length > 0;

            return (
              <li
                key={event.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-slate-300"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 shrink-0 rounded-lg border p-2 ${presentation.iconWrap}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${presentation.badgeClass}`}
                        >
                          {presentation.badge}
                        </span>
                        <a
                          href={event.repo.url}
                          target="_blank"
                          rel="noreferrer"
                          className="truncate font-mono text-xs font-medium text-cyan-700 hover:underline"
                        >
                          {event.repo.name}
                        </a>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <time
                          dateTime={event.createdAt}
                          title={new Date(event.createdAt).toLocaleString()}
                        >
                          {formatRelativeTime(event.createdAt)}
                        </time>
                        <a
                          href={event.targetUrl}
                          target="_blank"
                          rel="noreferrer"
                          title="Open on GitHub"
                          className="rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>

                    <p className="mt-1.5 text-sm font-medium text-slate-900">
                      {event.title}
                    </p>

                    {event.subtitle && (
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {event.subtitle}
                      </p>
                    )}

                    {hasCommits && (
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() => toggleExpand(event.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-600"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" />
                              <span>Hide commits ({event.commits.length})</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" />
                              <span>Show commits ({event.commits.length})</span>
                            </>
                          )}
                        </button>

                        {isExpanded && (
                          <ul className="mt-2 space-y-1.5 border-l-2 border-slate-200 pl-3">
                            {event.commits.map((commit, idx) => (
                              <li
                                key={`${commit.sha || idx}`}
                                className="flex items-start gap-2 text-xs"
                              >
                                <a
                                  href={commit.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-emerald-700 hover:bg-slate-200"
                                >
                                  {commit.shortSha}
                                </a>
                                <span className="break-words text-slate-700">
                                  {commit.message.split("\n")[0]}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
