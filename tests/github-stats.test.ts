import { describe, expect, it } from "vitest";
import { normalizeGitHubEvents } from "@/lib/github/parser";
import { computeActivityStats } from "@/lib/github/stats";
import type { RawGitHubEvent } from "@/types/github";

describe("computeActivityStats", () => {
  it("aggregates commits, PRs, issues, stars, active repos, and distribution", () => {
    const rawEvents: RawGitHubEvent[] = [
      {
        id: "1",
        type: "PushEvent",
        repo: { id: 1, name: "user/repo-a" },
        created_at: "2026-12-01T10:00:00Z",
        payload: {
          ref: "refs/heads/main",
          commits: [
            { sha: "111", message: "init" },
            { sha: "222", message: "fix" },
          ],
        },
      },
      {
        id: "2",
        type: "PushEvent",
        repo: { id: 2, name: "user/repo-b" },
        created_at: "2026-12-01T10:05:00Z",
        payload: {
          ref: "refs/heads/dev",
          size: 3,
        },
      },
      {
        id: "3",
        type: "PullRequestEvent",
        repo: { id: 1, name: "user/repo-a" },
        created_at: "2026-12-01T11:00:00Z",
        payload: {
          action: "opened",
          number: 5,
          pull_request: { title: "Add tests", merged: false },
        },
      },
      {
        id: "4",
        type: "PullRequestEvent",
        repo: { id: 1, name: "user/repo-a" },
        created_at: "2026-12-01T12:00:00Z",
        payload: {
          action: "closed",
          number: 4,
          pull_request: { title: "Old PR", merged: true },
        },
      },
      {
        id: "5",
        type: "WatchEvent",
        repo: { id: 3, name: "vercel/next.js" },
        created_at: "2026-12-01T13:00:00Z",
        payload: { action: "started" },
      },
      {
        id: "6",
        type: "IssuesEvent",
        repo: { id: 2, name: "user/repo-b" },
        created_at: "2026-12-01T14:00:00Z",
        payload: {
          action: "opened",
          issue: { number: 12, title: "Bug" },
        },
      },
    ];

    const normalized = normalizeGitHubEvents(rawEvents);
    const stats = computeActivityStats(normalized);

    expect(stats.totalEvents).toBe(6);
    expect(stats.totalCommits).toBe(5);
    expect(stats.openPrs).toBe(1);
    expect(stats.mergedPrs).toBe(1);
    expect(stats.closedPrs).toBe(0);
    expect(stats.openedIssues).toBe(1);
    expect(stats.starredRepos).toBe(1);
    expect(stats.activeRepos).toBe(3);
    expect(stats.activeRepoNames).toEqual([
      "user/repo-a",
      "user/repo-b",
      "vercel/next.js",
    ]);

    const pushBucket = stats.distribution.find((d) => d.category === "push");
    expect(pushBucket?.count).toBe(2);
    expect(pushBucket?.percentage).toBe(33);
  });

  it("handles empty events array cleanly", () => {
    const stats = computeActivityStats([]);
    expect(stats.totalEvents).toBe(0);
    expect(stats.totalCommits).toBe(0);
    expect(stats.activeRepos).toBe(0);
    expect(stats.distribution.every((d) => d.count === 0 && d.percentage === 0)).toBe(
      true
    );
  });
});
