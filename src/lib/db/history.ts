import type { ActivityStats, SearchHistoryItem } from "@/types/github";
import { prisma } from "@/lib/db/prisma";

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
    console.warn("[DB] Failed to record search history:", error);
    return null;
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
    console.warn("[DB] Failed to fetch search history:", error);
    return [];
  }
}

export async function deleteSearchHistoryItem(username: string): Promise<void> {
  try {
    await prisma.searchHistory.deleteMany({
      where: { username: username.trim().toLowerCase() },
    });
  } catch (error) {
    console.warn("[DB] Failed to delete search history item:", error);
  }
}

export async function clearSearchHistory(): Promise<void> {
  try {
    await prisma.searchHistory.deleteMany({});
  } catch (error) {
    console.warn("[DB] Failed to clear search history:", error);
  }
}
