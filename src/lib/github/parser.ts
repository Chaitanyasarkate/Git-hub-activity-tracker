import type {
  FallbackNormalizedEvent,
  IssueAction,
  IssuesNormalizedEvent,
  LifecycleNormalizedEvent,
  NormalizedCommit,
  NormalizedEvent,
  PullRequestAction,
  PullRequestNormalizedEvent,
  PushNormalizedEvent,
  RawGitHubEvent,
  RawPushCommit,
  WatchNormalizedEvent,
} from "@/types/github";

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function repoHtmlUrl(repoName: string): string {
  if (!repoName) return "https://github.com";
  return `https://github.com/${repoName}`;
}

function buildBase(raw: RawGitHubEvent) {
  const login = raw.actor?.login ?? "unknown";
  const repoName = raw.repo?.name ?? "unknown/repository";
  const repoUrl = repoHtmlUrl(repoName);

  return {
    id: String(raw.id),
    type: raw.type || "UnknownEvent",
    actor: {
      login,
      avatarUrl:
        raw.actor?.avatar_url ??
        `https://avatars.githubusercontent.com/${encodeURIComponent(login)}`,
      profileUrl: `https://github.com/${encodeURIComponent(login)}`,
    },
    repo: {
      name: repoName,
      url: repoUrl,
    },
    createdAt: raw.created_at,
  };
}

function normalizePushEvent(raw: RawGitHubEvent): PushNormalizedEvent {
  const base = buildBase(raw);
  const payload = asRecord(raw.payload);
  const ref = asString(payload.ref, "");
  const branch = ref.replace(/^refs\/heads\//, "") || "default";

  const rawCommits = Array.isArray(payload.commits)
    ? (payload.commits as RawPushCommit[])
    : [];

  const commits: NormalizedCommit[] = rawCommits
    .filter((c) => typeof c === "object" && c !== null)
    .map((commit) => {
      const sha = asString(commit.sha, "");
      const shortSha = sha ? sha.slice(0, 7) : "0000000";
      const message = asString(commit.message, "No commit message").trim();
      const url = sha
        ? `${base.repo.url}/commit/${sha}`
        : base.repo.url;

      return { sha, shortSha, message, url };
    });

  const payloadSize = asNumber(payload.size);
  const commitCount =
    commits.length > 0 ? commits.length : Math.max(payloadSize ?? 0, 1);

  const commitLabel = commitCount === 1 ? "1 commit" : `${commitCount} commits`;
  const firstHeadline = commits[0]?.message.split("\n")[0];

  return {
    ...base,
    kind: "push",
    category: "push",
    branch,
    commitCount,
    commits,
    title: `Pushed ${commitLabel} to ${branch}`,
    subtitle: firstHeadline,
    targetUrl: `${base.repo.url}/tree/${encodeURIComponent(branch)}`,
  };
}

function normalizePullRequestEvent(
  raw: RawGitHubEvent
): PullRequestNormalizedEvent {
  const base = buildBase(raw);
  const payload = asRecord(raw.payload);
  const pr = asRecord(payload.pull_request);
  const rawAction = asString(payload.action, "updated");
  const isMerged = rawAction === "closed" && pr.merged === true;

  let action: PullRequestAction = "other";
  if (isMerged) {
    action = "merged";
  } else if (
    rawAction === "opened" ||
    rawAction === "closed" ||
    rawAction === "reopened"
  ) {
    action = rawAction;
  }

  const prNumber = asNumber(payload.number) ?? asNumber(pr.number);
  const prTitle = asString(pr.title, "") || `Pull request ${prNumber ? `#${prNumber}` : ""}`.trim();
  const prUrl =
    asString(pr.html_url, "") ||
    (prNumber ? `${base.repo.url}/pull/${prNumber}` : base.repo.url);

  const verb = action === "other" ? rawAction : action;
  const numSuffix = prNumber ? ` #${prNumber}` : "";

  return {
    ...base,
    kind: "pull_request",
    category: "pull_request",
    action,
    rawAction,
    prNumber,
    prTitle,
    title: `${verb.charAt(0).toUpperCase() + verb.slice(1)} pull request${numSuffix}`,
    subtitle: prTitle,
    targetUrl: prUrl,
  };
}

function normalizeIssuesEvent(raw: RawGitHubEvent): IssuesNormalizedEvent {
  const base = buildBase(raw);
  const payload = asRecord(raw.payload);
  const issue = asRecord(payload.issue);
  const rawAction = asString(payload.action, "updated");

  let action: IssueAction = "other";
  if (
    rawAction === "opened" ||
    rawAction === "closed" ||
    rawAction === "reopened"
  ) {
    action = rawAction;
  }

  const issueNumber = asNumber(issue.number);
  const issueTitle =
    asString(issue.title, "") ||
    `Issue ${issueNumber ? `#${issueNumber}` : ""}`.trim();
  const issueUrl =
    asString(issue.html_url, "") ||
    (issueNumber ? `${base.repo.url}/issues/${issueNumber}` : base.repo.url);

  const verb = action === "other" ? rawAction : action;
  const numSuffix = issueNumber ? ` #${issueNumber}` : "";

  return {
    ...base,
    kind: "issues",
    category: "issues",
    action,
    rawAction,
    issueNumber,
    issueTitle,
    title: `${verb.charAt(0).toUpperCase() + verb.slice(1)} issue${numSuffix}`,
    subtitle: issueTitle,
    targetUrl: issueUrl,
  };
}

function normalizeWatchEvent(raw: RawGitHubEvent): WatchNormalizedEvent {
  const base = buildBase(raw);
  const payload = asRecord(raw.payload);
  const action = asString(payload.action, "started");

  return {
    ...base,
    kind: "watch",
    category: "watch",
    action,
    title: `Starred ${base.repo.name}`,
    subtitle: "Added repository to stars",
    targetUrl: base.repo.url,
  };
}

function normalizeLifecycleEvent(
  raw: RawGitHubEvent,
  kind: "create" | "delete"
): LifecycleNormalizedEvent {
  const base = buildBase(raw);
  const payload = asRecord(raw.payload);
  const refType = asString(payload.ref_type, "repository");
  const ref = payload.ref ? asString(payload.ref) : null;
  const operation = kind === "create" ? "created" : "deleted";
  const verb = kind === "create" ? "Created" : "Deleted";

  const targetUrl =
    kind === "create" && ref && (refType === "branch" || refType === "tag")
      ? `${base.repo.url}/tree/${encodeURIComponent(ref)}`
      : base.repo.url;

  return {
    ...base,
    kind,
    category: "lifecycle",
    operation,
    refType,
    ref,
    title: ref ? `${verb} ${refType} ${ref}` : `${verb} ${refType}`,
    subtitle: base.repo.name,
    targetUrl,
  };
}

function normalizeFallbackEvent(raw: RawGitHubEvent): FallbackNormalizedEvent {
  const base = buildBase(raw);
  const payload = asRecord(raw.payload);
  const eventType = raw.type || "Event";

  let summary = `Triggered ${eventType.replace(/Event$/, "")}`;
  let subtitle: string | undefined;
  let targetUrl = base.repo.url;

  switch (eventType) {
    case "ForkEvent": {
      const forkee = asRecord(payload.forkee);
      const forkFullName = asString(forkee.full_name, "");
      summary = forkFullName
        ? `Forked ${base.repo.name} to ${forkFullName}`
        : `Forked ${base.repo.name}`;
      targetUrl = asString(forkee.html_url, base.repo.url);
      break;
    }
    case "IssueCommentEvent": {
      const issue = asRecord(payload.issue);
      const comment = asRecord(payload.comment);
      const num = asNumber(issue.number);
      const issueTitle = asString(issue.title, "");
      summary = num ? `Commented on #${num}` : "Commented on an issue or PR";
      subtitle = issueTitle || asString(comment.body, "").slice(0, 100) || undefined;
      targetUrl = asString(comment.html_url, asString(issue.html_url, base.repo.url));
      break;
    }
    case "PullRequestReviewEvent": {
      const pr = asRecord(payload.pull_request);
      const review = asRecord(payload.review);
      const state = asString(review.state, "reviewed").replace(/_/g, " ");
      const num = asNumber(pr.number);
      summary = num ? `Submitted review (${state}) on PR #${num}` : `Reviewed a pull request`;
      subtitle = asString(pr.title, "") || undefined;
      targetUrl = asString(review.html_url, asString(pr.html_url, base.repo.url));
      break;
    }
    case "PullRequestReviewCommentEvent": {
      const pr = asRecord(payload.pull_request);
      const comment = asRecord(payload.comment);
      const num = asNumber(pr.number);
      summary = num ? `Commented on PR #${num} diff` : "Commented on pull request diff";
      subtitle = asString(pr.title, "") || undefined;
      targetUrl = asString(comment.html_url, base.repo.url);
      break;
    }
    case "ReleaseEvent": {
      const release = asRecord(payload.release);
      const tag = asString(release.tag_name, "");
      const action = asString(payload.action, "published");
      summary = tag ? `${action} release ${tag}` : `${action} a release`;
      subtitle = asString(release.name, "") || undefined;
      targetUrl = asString(release.html_url, base.repo.url);
      break;
    }
    case "PublicEvent": {
      summary = `Made ${base.repo.name} public`;
      break;
    }
    default: {
      const action = asString(payload.action, "");
      const readable = eventType.replace(/Event$/, "").replace(/([A-Z])/g, " $1").trim();
      summary = action ? `${readable} (${action})` : readable;
      break;
    }
  }

  return {
    ...base,
    kind: "other",
    category: "other",
    eventType,
    summary,
    title: summary,
    subtitle,
    targetUrl,
  };
}

export function normalizeGitHubEvent(raw: RawGitHubEvent): NormalizedEvent {
  switch (raw.type) {
    case "PushEvent":
      return normalizePushEvent(raw);
    case "PullRequestEvent":
      return normalizePullRequestEvent(raw);
    case "IssuesEvent":
      return normalizeIssuesEvent(raw);
    case "WatchEvent":
      return normalizeWatchEvent(raw);
    case "CreateEvent":
      return normalizeLifecycleEvent(raw, "create");
    case "DeleteEvent":
      return normalizeLifecycleEvent(raw, "delete");
    default:
      return normalizeFallbackEvent(raw);
  }
}

export function normalizeGitHubEvents(
  rawEvents: RawGitHubEvent[]
): NormalizedEvent[] {
  return rawEvents.map(normalizeGitHubEvent);
}
