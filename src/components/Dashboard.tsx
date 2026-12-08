"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ExternalLink, Github, Sparkles } from "lucide-react";
import type {
  ApiErrorPayload,
  RateLimitInfo,
  SearchHistoryItem,
  UserActivityResponse,
} from "@/types/github";
import { ActivityChart } from "@/components/ActivityChart";
import { ActivityTimeline } from "@/components/ActivityTimeline";
import { ErrorBanner } from "@/components/ErrorBanner";
import { QuickStats } from "@/components/QuickStats";
import { RateLimitIndicator } from "@/components/RateLimitIndicator";
import { SearchBar } from "@/components/SearchBar";
import { SearchHistory } from "@/components/SearchHistory";
import {
  loadLocalHistory,
  mergeHistoryLists,
  saveLocalHistory,
  upsertHistoryFromResponse,
} from "@/lib/utils/history-storage";

interface DashboardProps {
  initialHistory: SearchHistoryItem[];
  initialUsername?: string;
  githubTokenConfigured: boolean;
}

export function Dashboard({
  initialHistory,
  initialUsername,
  githubTokenConfigured,
}: DashboardProps) {
  const [username, setUsername] = useState(initialUsername ?? "");
  const [forceRefresh, setForceRefresh] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [data, setData] = useState<UserActivityResponse | null>(null);
  const [error, setError] = useState<ApiErrorPayload["error"] | null>(null);
  const [history, setHistory] = useState<SearchHistoryItem[]>(initialHistory);
  const [latestRateLimit, setLatestRateLimit] = useState<RateLimitInfo | null>(
    null
  );

  useEffect(() => {
    const localItems = loadLocalHistory();
    if (localItems.length > 0) {
      setHistory((prev) => mergeHistoryLists(prev, localItems));
    }
  }, []);

  const refreshHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/history", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { history: SearchHistoryItem[] };
        if (json.history.length > 0) {
          setHistory((prev) => {
            const merged = mergeHistoryLists(json.history, prev);
            saveLocalHistory(merged);
            return merged;
          });
        }
      }
    } catch {
      // Non-critical
    }
  }, []);

  const fetchActivity = useCallback(
    async (targetUsername: string, bypassCache = false) => {
      const trimmed = targetUsername.trim();
      if (!trimmed) return;

      setIsLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        if (bypassCache) {
          params.set("refresh", "true");
        }
        const queryString = params.toString();
        const url = `/api/github/${encodeURIComponent(trimmed)}${
          queryString ? `?${queryString}` : ""
        }`;

        const response = await fetch(url, { cache: "no-store" });
        const json = (await response.json()) as
          | UserActivityResponse
          | ApiErrorPayload;

        if (!response.ok || "error" in json) {
          const errPayload =
            "error" in json
              ? json.error
              : {
                  code: "UPSTREAM_ERROR",
                  message: "Failed to fetch GitHub activity.",
                };
          setError(errPayload);
          if (errPayload.rateLimit) {
            setLatestRateLimit(errPayload.rateLimit);
          }
          return;
        }

        setData(json);
        setUsername(json.username);
        if (json.rateLimit) {
          setLatestRateLimit(json.rateLimit);
        }

        setHistory((prev) => {
          const updated = upsertHistoryFromResponse(prev, json);
          saveLocalHistory(updated);
          return updated;
        });

        if (typeof window !== "undefined") {
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.set("user", json.username);
          window.history.replaceState({}, "", nextUrl.toString());
        }

        await refreshHistory();
      } catch (err) {
        setError({
          code: "NETWORK_ERROR",
          message: "Unable to connect to the server.",
          details: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setIsLoading(false);
      }
    },
    [refreshHistory]
  );

  useEffect(() => {
    if (initialUsername) {
      void fetchActivity(initialUsername, false);
    }
  }, [initialUsername, fetchActivity]);

  const handleDeleteHistoryItem = async (target: string) => {
    const normalized = target.toLowerCase();
    setHistory((prev) => {
      const next = prev.filter(
        (item) => item.username.toLowerCase() !== normalized
      );
      saveLocalHistory(next);
      return next;
    });

    try {
      await fetch(`/api/history?username=${encodeURIComponent(target)}`, {
        method: "DELETE",
      });
    } catch {
      // Ignore
    }
  };

  const handleClearHistory = async () => {
    setHistory([]);
    saveLocalHistory([]);

    try {
      await fetch("/api/history", { method: "DELETE" });
    } catch {
      // Ignore
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 shadow-sm">
            <Github className="h-6 w-6 text-emerald-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              GitHub Activity Tracker
            </h1>
          </div>
        </div>

        <RateLimitIndicator
          rateLimit={data?.rateLimit ?? latestRateLimit}
          cache={data?.cache ?? null}
          githubTokenConfigured={githubTokenConfigured}
        />
      </header>

      {/* Search Bar */}
      <div className="mb-6">
        <SearchBar
          username={username}
          onUsernameChange={setUsername}
          onSubmit={(target, refresh) =>
            void fetchActivity(target ?? username, refresh ?? forceRefresh)
          }
          forceRefresh={forceRefresh}
          onForceRefreshToggle={setForceRefresh}
          isLoading={isLoading}
          hasActiveData={Boolean(data)}
        />
      </div>

      {/* Error State */}
      {error && (
        <div className="mb-6">
          <ErrorBanner
            error={error}
            onRetry={() => void fetchActivity(username, true)}
          />
        </div>
      )}

      {/* Main Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {data ? (
            <>
              {/* Profile strip */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-3.5">
                  {data.actor?.avatarUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={data.actor.avatarUrl}
                      alt={data.username}
                      className="h-12 w-12 rounded-full border border-slate-200 object-cover"
                    />
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base font-bold text-slate-900">
                        @{data.username}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                        {data.stats.totalEvents} events fetched
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Cached at{" "}
                      {new Date(data.cache.cachedAt).toLocaleTimeString()} via{" "}
                      <span className="font-mono text-slate-700">
                        {data.cache.backend}
                      </span>
                    </p>
                  </div>
                </div>

                {data.actor?.profileUrl && (
                  <a
                    href={data.actor.profileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-emerald-500 hover:text-emerald-700"
                  >
                    <span>View Profile</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              <QuickStats stats={data.stats} />
              <ActivityTimeline events={data.events} />
            </>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
              <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
                <Sparkles className="h-7 w-7 text-emerald-600" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                Inspect any public GitHub developer
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                Enter a GitHub username above or pick a recent search to view
                commits, pull requests, issues, starred repositories, and an
                interactive activity breakdown.
              </p>
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <aside className="space-y-6 lg:col-span-4">
          {data && <ActivityChart stats={data.stats} />}

          <SearchHistory
            items={history}
            activeUsername={data?.username}
            onSelect={(selected) => {
              setUsername(selected);
              void fetchActivity(selected, forceRefresh);
            }}
            onDeleteItem={(target) => void handleDeleteHistoryItem(target)}
            onClearAll={() => void handleClearHistory()}
          />
        </aside>
      </div>
    </div>
  );
}
