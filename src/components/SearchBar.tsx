"use client";

import React from "react";
import { Loader2, RefreshCw, Search } from "lucide-react";

const SAMPLE_USERNAMES = ["torvalds", "gaearon", "sindresorhus", "tj"];

interface SearchBarProps {
  username: string;
  onUsernameChange: (value: string) => void;
  onSubmit: (targetUsername?: string, forceRefresh?: boolean) => void;
  forceRefresh: boolean;
  onForceRefreshToggle: (value: boolean) => void;
  isLoading: boolean;
  hasActiveData: boolean;
}

export function SearchBar({
  username,
  onUsernameChange,
  onSubmit,
  forceRefresh,
  onForceRefreshToggle,
  isLoading,
  hasActiveData,
}: SearchBarProps) {
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || isLoading) return;
    onSubmit(username.trim(), forceRefresh);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <form
        onSubmit={handleFormSubmit}
        className="flex flex-col gap-3 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
            <span className="font-mono text-sm font-medium text-slate-400">
              @
            </span>
          </div>
          <input
            type="text"
            value={username}
            onChange={(e) => onUsernameChange(e.target.value)}
            placeholder="Enter a GitHub username (e.g. octocat, torvalds)..."
            aria-label="GitHub username"
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-9 pr-4 font-mono text-sm text-slate-900 placeholder-slate-400 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onForceRefreshToggle(!forceRefresh)}
            aria-pressed={forceRefresh}
            title="Bypass the 5-minute Redis/memory cache and fetch fresh events from GitHub"
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-3 text-xs font-medium transition ${
              forceRefresh
                ? "border-amber-400 bg-amber-50 text-amber-800"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:text-slate-900"
            }`}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${forceRefresh ? "text-amber-600" : ""}`}
            />
            <span>Force Refresh</span>
          </button>

          {hasActiveData && (
            <button
              type="button"
              disabled={isLoading || !username.trim()}
              onClick={() => onSubmit(username.trim(), true)}
              title="Invalidate cache and reload immediately"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-3 text-slate-600 transition hover:border-emerald-500 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
              />
              <span className="sr-only">Refresh now</span>
            </button>
          )}

          <button
            type="submit"
            disabled={isLoading || !username.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Tracking...</span>
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                <span>Track Activity</span>
              </>
            )}
          </button>
        </div>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span>Try popular developers:</span>
        {SAMPLE_USERNAMES.map((sample) => (
          <button
            key={sample}
            type="button"
            disabled={isLoading}
            onClick={() => {
              onUsernameChange(sample);
              onSubmit(sample, forceRefresh);
            }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-700 transition hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
          >
            @{sample}
          </button>
        ))}
      </div>
    </div>
  );
}
