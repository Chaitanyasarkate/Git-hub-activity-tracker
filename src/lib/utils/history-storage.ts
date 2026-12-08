import type { SearchHistoryItem, UserActivityResponse } from "@/types/github";

const STORAGE_KEY = "github-activity-tracker:search-history";
const MAX_HISTORY_ITEMS = 12;

export function loadLocalHistory(): SearchHistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SearchHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalHistory(items: SearchHistoryItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function mergeHistoryLists(
  primary: SearchHistoryItem[],
  secondary: SearchHistoryItem[],
  limit = MAX_HISTORY_ITEMS
): SearchHistoryItem[] {
  const byUsername = new Map<string, SearchHistoryItem>();

  for (const item of [...secondary, ...primary]) {
    const key = item.username.toLowerCase();
    const existing = byUsername.get(key);
    if (!existing) {
      byUsername.set(key, item);
      continue;
    }

    const existingTs = Date.parse(existing.lastSearchedAt) || 0;
    const itemTs = Date.parse(item.lastSearchedAt) || 0;
    const newer = itemTs >= existingTs ? item : existing;
    byUsername.set(key, {
      ...newer,
      searchCount: Math.max(existing.searchCount, item.searchCount),
    });
  }

  return Array.from(byUsername.values())
    .sort(
      (a, b) =>
        (Date.parse(b.lastSearchedAt) || 0) -
        (Date.parse(a.lastSearchedAt) || 0)
    )
    .slice(0, limit);
}

export function upsertHistoryFromResponse(
  current: SearchHistoryItem[],
  response: UserActivityResponse
): SearchHistoryItem[] {
  const normalized = response.username.toLowerCase();
  const existing = current.find(
    (item) => item.username.toLowerCase() === normalized
  );

  const nextItem: SearchHistoryItem = {
    id: existing?.id ?? `local-${normalized}`,
    username: normalized,
    avatarUrl: response.actor?.avatarUrl ?? existing?.avatarUrl ?? null,
    totalCommits: response.stats.totalCommits,
    openPrs: response.stats.openPrs,
    starredRepos: response.stats.starredRepos,
    activeRepos: response.stats.activeRepos,
    eventCount: response.stats.totalEvents,
    searchCount: (existing?.searchCount ?? 0) + 1,
    lastSearchedAt: new Date().toISOString(),
  };

  const remaining = current.filter(
    (item) => item.username.toLowerCase() !== normalized
  );

  return [nextItem, ...remaining].slice(0, MAX_HISTORY_ITEMS);
}
