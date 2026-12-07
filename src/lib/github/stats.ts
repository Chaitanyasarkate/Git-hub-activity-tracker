import type {
  ActivityStats,
  EventCategory,
  EventDistributionItem,
  NormalizedEvent,
} from "@/types/github";

const CATEGORY_LABELS: Record<EventCategory, string> = {
  push: "Pushes",
  pull_request: "Pull Requests",
  issues: "Issues",
  watch: "Stars",
  lifecycle: "Branches & Tags",
  other: "Other",
};

const CATEGORY_ORDER: EventCategory[] = [
  "push",
  "pull_request",
  "issues",
  "watch",
  "lifecycle",
  "other",
];

export function computeActivityStats(events: NormalizedEvent[]): ActivityStats {
  let totalCommits = 0;
  let openPrs = 0;
  let mergedPrs = 0;
  let closedPrs = 0;
  let openedIssues = 0;
  let closedIssues = 0;
  let starredRepos = 0;

  const repoSet = new Set<string>();
  const categoryCounts: Record<EventCategory, number> = {
    push: 0,
    pull_request: 0,
    issues: 0,
    watch: 0,
    lifecycle: 0,
    other: 0,
  };

  for (const event of events) {
    categoryCounts[event.category] += 1;
    if (event.repo.name && event.repo.name !== "unknown/repository") {
      repoSet.add(event.repo.name);
    }

    switch (event.kind) {
      case "push":
        totalCommits += event.commitCount;
        break;
      case "pull_request":
        if (event.action === "opened" || event.action === "reopened") {
          openPrs += 1;
        } else if (event.action === "merged") {
          mergedPrs += 1;
        } else if (event.action === "closed") {
          closedPrs += 1;
        }
        break;
      case "issues":
        if (event.action === "opened" || event.action === "reopened") {
          openedIssues += 1;
        } else if (event.action === "closed") {
          closedIssues += 1;
        }
        break;
      case "watch":
        starredRepos += 1;
        break;
      default:
        break;
    }
  }

  const totalEvents = events.length;
  const distribution: EventDistributionItem[] = CATEGORY_ORDER.map((category) => {
    const count = categoryCounts[category];
    const percentage =
      totalEvents > 0 ? Math.round((count / totalEvents) * 100) : 0;
    return {
      category,
      label: CATEGORY_LABELS[category],
      count,
      percentage,
    };
  });

  const activeRepoNames = Array.from(repoSet);

  return {
    totalEvents,
    totalCommits,
    openPrs,
    mergedPrs,
    closedPrs,
    openedIssues,
    closedIssues,
    starredRepos,
    activeRepos: activeRepoNames.length,
    activeRepoNames,
    distribution,
  };
}
