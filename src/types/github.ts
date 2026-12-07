export type EventCategory =
  | "push"
  | "pull_request"
  | "issues"
  | "watch"
  | "lifecycle"
  | "other";

export interface RawGitHubActor {
  id: number;
  login: string;
  display_login?: string;
  avatar_url?: string;
  url?: string;
}

export interface RawGitHubRepo {
  id: number;
  name: string;
  url?: string;
}

export interface RawPushCommit {
  sha: string;
  message: string;
  url?: string;
  distinct?: boolean;
  author?: {
    name?: string;
    email?: string;
  };
}

export interface RawGitHubEvent {
  id: string;
  type: string;
  actor?: RawGitHubActor;
  repo?: RawGitHubRepo;
  payload?: Record<string, unknown>;
  public?: boolean;
  created_at: string;
}

export interface NormalizedEventBase {
  id: string;
  type: string;
  category: EventCategory;
  actor: {
    login: string;
    avatarUrl: string;
    profileUrl: string;
  };
  repo: {
    name: string;
    url: string;
  };
  createdAt: string;
  title: string;
  subtitle?: string;
  targetUrl: string;
}

export interface NormalizedCommit {
  sha: string;
  shortSha: string;
  message: string;
  url: string;
}

export interface PushNormalizedEvent extends NormalizedEventBase {
  kind: "push";
  category: "push";
  branch: string;
  commitCount: number;
  commits: NormalizedCommit[];
}

export type PullRequestAction = "opened" | "closed" | "merged" | "reopened" | "other";

export interface PullRequestNormalizedEvent extends NormalizedEventBase {
  kind: "pull_request";
  category: "pull_request";
  action: PullRequestAction;
  rawAction: string;
  prNumber: number | null;
  prTitle: string;
}

export type IssueAction = "opened" | "closed" | "reopened" | "other";

export interface IssuesNormalizedEvent extends NormalizedEventBase {
  kind: "issues";
  category: "issues";
  action: IssueAction;
  rawAction: string;
  issueNumber: number | null;
  issueTitle: string;
}

export interface WatchNormalizedEvent extends NormalizedEventBase {
  kind: "watch";
  category: "watch";
  action: string;
}

export interface LifecycleNormalizedEvent extends NormalizedEventBase {
  kind: "create" | "delete";
  category: "lifecycle";
  operation: "created" | "deleted";
  refType: string;
  ref: string | null;
}

export interface FallbackNormalizedEvent extends NormalizedEventBase {
  kind: "other";
  category: "other";
  eventType: string;
  summary: string;
}

export type NormalizedEvent =
  | PushNormalizedEvent
  | PullRequestNormalizedEvent
  | IssuesNormalizedEvent
  | WatchNormalizedEvent
  | LifecycleNormalizedEvent
  | FallbackNormalizedEvent;

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  used: number;
  resetAt: number;
  resetAtIso: string;
  authenticated: boolean;
}

export interface EventDistributionItem {
  category: EventCategory;
  label: string;
  count: number;
  percentage: number;
}

export interface ActivityStats {
  totalEvents: number;
  totalCommits: number;
  openPrs: number;
  mergedPrs: number;
  closedPrs: number;
  openedIssues: number;
  closedIssues: number;
  starredRepos: number;
  activeRepos: number;
  activeRepoNames: string[];
  distribution: EventDistributionItem[];
}

export type CacheStatus = "HIT" | "MISS" | "BYPASS";
export type CacheBackend = "redis" | "upstash" | "memory";

export interface CacheMetadata {
  status: CacheStatus;
  backend: CacheBackend;
  key: string;
  ttlSeconds: number;
  cachedAt: string;
}

export interface UserActivityResponse {
  username: string;
  actor: {
    login: string;
    avatarUrl: string;
    profileUrl: string;
  } | null;
  events: NormalizedEvent[];
  stats: ActivityStats;
  rateLimit: RateLimitInfo | null;
  cache: CacheMetadata;
}

export interface SearchHistoryItem {
  id: string;
  username: string;
  avatarUrl: string | null;
  totalCommits: number;
  openPrs: number;
  starredRepos: number;
  activeRepos: number;
  eventCount: number;
  searchCount: number;
  lastSearchedAt: string;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: string;
    resetAt?: number;
    resetAtIso?: string;
    countdown?: string;
    rateLimit?: RateLimitInfo;
  };
}
