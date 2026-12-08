import type { ActivityStats, SearchHistoryItem } from "@/types/github";
import { prisma } from "@/lib/db/prisma";

const globalForMemoryHistory = globalThis as unknown as {
  memorySearchHistory?: Map<string, SearchHistoryItem>;
};

function getMemoryHistoryStore(): Map<string, SearchHistoryItem> {
  if (!globalForMemoryHistory.memorySearchHistory) {
    globalForMemoryHistory.memorySearchHistory = new Map();
  }
  return globalForMemoryHistory.memorySearchHistory;
}

function recordInMemory(params: {
  username: string;
  avatarUrl?: string | null;
  stats: ActivityStats;
}): SearchHistoryItem {
  const store = getMemoryHistoryStore();
  const normalized = params.username.trim().toLowerCase();
  const existing = store.get(normalized);

  const item: SearchHistoryItem = {
    id: existing?.id ?? `mem-${normalized}`,
    username: normalized,
    avatarUrl: params.avatarUrl ?? existing?.avatarUrl ?? null,
    totalCommits: params.stats.totalCommits,
    openPrs: params.stats.openPrs,
    starredRepos: params.stats.starredRepos,
    activeRepos: params.stats.activeRepos,
    eventCount: params.stats.totalEvents,
    searchCount: (existing?.searchCount ?? 0) + 1,
    lastSearchedAt: new Date().toISOString(),
  };

  store.set(normalized, item);
  return item;
}

function getFromMemory(limit: number): SearchHistoryItem[] {
  return Array.from(getMemoryHistoryStore().values())
    .sort(
      (a, b) =>
        (Date.parse(b.lastSearchedAt) || 0) -
        (Date.parse(a.lastSearchedAt) || 0)
    )
    .slice(0, limit);
}

export async function recordUserSearch(params: {
  username: string;
  avatarUrl?: string | null;
  stats: ActivityStats;
}): Promise<SearchHistoryItem | null> {
  const normalized = params.username.trim().toLowerCase();
  try {
    const row = await prisma.searchHistory.upsert({
      where: { username: normalized },
      create: {
        username: normalized,
        avatarUrl: params.avatarUrl ?? null,
        totalCommits: params.stats.totalCommits,
        openPrs: params.stats.openPrs,
        starredRepos: params.stats.starredRepos,
        activeRepos: params.stats.activeRepos,
        eventCount: params.stats.totalEvents,
        searchCount: 1,
        lastSearchedAt: new Date(),
      },
      update: {
        avatarUrl: params.avatarUrl ?? undefined,
        totalCommits: params.stats.totalCommits,
        openPrs: params.stats.openPrs,
        starredRepos: params.stats.starredRepos,
        activeRepos: params.stats.activeRepos,
        eventCount: params.stats.totalEvents,
        searchCount: { increment: 1 },
        lastSearchedAt: new Date(),
      },
    });

    return {
      id: row.id,
      username: row.username,
      avatarUrl: row.avatarUrl,
      totalCommits: row.totalCommits,
      openPrs: row.openPrs,
      starredRepos: row.starredRepos,
      activeRepos: row.activeRepos,
      eventCount: row.eventCount,
      searchCount: row.searchCount,
      lastSearchedAt: row.lastSearchedAt.toISOString(),
    };
  } catch (error) {
    console.warn("[DB] Falling back to in-memory search history:", error);
    return recordInMemory(params);
  }
}

export async function getRecentSearches(
  limit = 12
): Promise<SearchHistoryItem[]> {
  try {
    const rows = await prisma.searchHistory.findMany({
      orderBy: { lastSearchedAt: "desc" },
      take: limit,
    });

    return rows.map((row) => ({
      id: row.id,
      username: row.username,
      avatarUrl: row.avatarUrl,
      totalCommits: row.totalCommits,
      openPrs: row.openPrs,
      starredRepos: row.starredRepos,
      activeRepos: row.activeRepos,
      eventCount: row.eventCount,
      searchCount: row.searchCount,
      lastSearchedAt: row.lastSearchedAt.toISOString(),
    }));
  } catch (error) {
    console.warn("[DB] Falling back to in-memory search history:", error);
    return getFromMemory(limit);
  }
}

export async function deleteSearchHistoryItem(username: string): Promise<void> {
  const normalized = username.trim().toLowerCase();
  getMemoryHistoryStore().delete(normalized);
  try {
    await prisma.searchHistory.deleteMany({
      where: { username: normalized },
    });
  } catch (error) {
    console.warn("[DB] Failed to delete search history item:", error);
  }
}

export async function clearSearchHistory(): Promise<void> {
  getMemoryHistoryStore().clear();
  try {
    await prisma.searchHistory.deleteMany({});
  } catch (error) {
    console.warn("[DB] Failed to clear search history:", error);
  }
}
