"use client";

import React from "react";
import { History, Trash2, X } from "lucide-react";
import type { SearchHistoryItem } from "@/types/github";
import { formatRelativeTime } from "@/lib/utils/time";

interface SearchHistoryProps {
  items: SearchHistoryItem[];
  activeUsername?: string;
  onSelect: (username: string) => void;
  onDeleteItem: (username: string) => void;
  onClearAll: () => void;
}

export function SearchHistory({
  items,
  activeUsername,
  onSelect,
  onDeleteItem,
  onClearAll,
}: SearchHistoryProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-cyan-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Recent Searches
          </h2>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-500 transition hover:bg-slate-100 hover:text-rose-600"
          >
            <Trash2 className="h-3 w-3" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="py-4 text-xs text-slate-500">
          Searched GitHub usernames and their aggregate stats will appear here.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => {
            const isActive =
              activeUsername?.toLowerCase() === item.username.toLowerCase();

            return (
              <li
                key={item.id}
                className={`group flex items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                  isActive
                    ? "border-emerald-400 bg-emerald-50"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(item.username)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  {item.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.avatarUrl}
                      alt={item.username}
                      className="h-8 w-8 shrink-0 rounded-full border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 font-mono text-xs text-slate-700">
                      {item.username.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-mono text-xs font-semibold text-slate-900">
                        @{item.username}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                        ×{item.searchCount}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-slate-500">
                      {item.totalCommits} commits · {item.activeRepos} repos ·{" "}
                      {formatRelativeTime(item.lastSearchedAt)}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteItem(item.username)}
                  title={`Remove @${item.username} from history`}
                  className="rounded-lg p-1 text-slate-400 opacity-0 transition hover:bg-slate-100 hover:text-rose-600 group-hover:opacity-100 focus:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                  <span className="sr-only">Remove {item.username}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
