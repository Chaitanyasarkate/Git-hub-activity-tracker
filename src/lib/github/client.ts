import type { RateLimitInfo, RawGitHubEvent } from "@/types/github";
import { createRateLimitError, GitHubApiError } from "@/lib/github/errors";

const GITHUB_API_BASE = "https://api.github.com";
const GITHUB_USERNAME_REGEX = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_BASE_DELAY_MS = 300;

export interface FetchUserEventsOptions {
  token?: string;
  perPage?: number;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

export interface FetchUserEventsResult {
  username: string;
  events: RawGitHubEvent[];
  rateLimit: RateLimitInfo | null;
}

export function validateGitHubUsername(rawUsername: string): string {
  const trimmed = rawUsername.trim();
  if (!trimmed || !GITHUB_USERNAME_REGEX.test(trimmed)) {
    throw new GitHubApiError({
      code: "INVALID_USERNAME",
      statusCode: 400,
      message:
        "Invalid GitHub username. Usernames must be 1-39 alphanumeric characters or single hyphens, and cannot start or end with a hyphen.",
    });
  }
  return trimmed.toLowerCase();
}

export function parseRateLimitHeaders(
  headers: Headers,
  authenticated: boolean
): RateLimitInfo | null {
  const limitHeader = headers.get("x-ratelimit-limit");
  const remainingHeader = headers.get("x-ratelimit-remaining");
  const resetHeader = headers.get("x-ratelimit-reset");
  const usedHeader = headers.get("x-ratelimit-used");

  if (!limitHeader && !remainingHeader && !resetHeader) {
    return null;
  }

  const limit = Number.parseInt(limitHeader ?? (authenticated ? "5000" : "60"), 10);
  const remaining = Number.parseInt(remainingHeader ?? "0", 10);
  const resetAt = Number.parseInt(resetHeader ?? "0", 10);
  const used = Number.parseInt(
    usedHeader ?? String(Math.max(0, limit - remaining)),
    10
  );

  if (Number.isNaN(limit) || Number.isNaN(remaining) || Number.isNaN(resetAt)) {
    return null;
  }

  return {
    limit,
    remaining,
    used: Number.isNaN(used) ? Math.max(0, limit - remaining) : used,
    resetAt,
    resetAtIso: resetAt > 0 ? new Date(resetAt * 1000).toISOString() : "",
    authenticated,
  };
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

function getRetryDelayMs(attempt: number, baseDelayMs: number): number {
  const exponential = baseDelayMs * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * 100);
  return exponential + jitter;
}

export async function fetchUserEvents(
  rawUsername: string,
  options: FetchUserEventsOptions = {}
): Promise<FetchUserEventsResult> {
  const username = validateGitHubUsername(rawUsername);
  const token = (options.token ?? process.env.GITHUB_TOKEN)?.trim() || undefined;
  const authenticated = Boolean(token);
  const perPage = Math.min(Math.max(options.perPage ?? 30, 1), 100);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const fetchFn = options.fetchImpl ?? fetch;
  const sleepFn = options.sleepImpl ?? defaultSleep;

  const url = `${GITHUB_API_BASE}/users/${encodeURIComponent(username)}/events?per_page=${perPage}`;
  const headers: Record<string, string> = {
    "User-Agent": "github-activity-tracker",
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchFn(url, {
        method: "GET",
        headers,
        signal: controller.signal,
        cache: "no-store",
      });

      clearTimeout(timer);

      const rateLimit = parseRateLimitHeaders(response.headers, authenticated);

      if (response.status === 404) {
        throw new GitHubApiError({
          code: "USER_NOT_FOUND",
          statusCode: 404,
          message: "User not found",
          details: `No public GitHub account matched "${username}".`,
          rateLimit: rateLimit ?? undefined,
        });
      }

      if (response.status === 403 || response.status === 429) {
        const retryAfterHeader = response.headers.get("retry-after");
        const retryAfterSec = retryAfterHeader
          ? Number.parseInt(retryAfterHeader, 10)
          : NaN;

        const effectiveRateLimit: RateLimitInfo | undefined =
          rateLimit ??
          (!Number.isNaN(retryAfterSec)
            ? {
                limit: authenticated ? 5000 : 60,
                remaining: 0,
                used: authenticated ? 5000 : 60,
                resetAt: Math.floor(Date.now() / 1000) + retryAfterSec,
                resetAtIso: new Date(
                  Date.now() + retryAfterSec * 1000
                ).toISOString(),
                authenticated,
              }
            : undefined);

        throw createRateLimitError(response.status, effectiveRateLimit);
      }

      if (response.status >= 500) {
        const upstreamError = new GitHubApiError({
          code: "UPSTREAM_ERROR",
          statusCode: response.status,
          message: `GitHub API returned status ${response.status}`,
          rateLimit: rateLimit ?? undefined,
        });

        if (attempt < maxRetries) {
          await sleepFn(getRetryDelayMs(attempt, baseDelayMs));
          lastError = upstreamError;
          continue;
        }
        throw upstreamError;
      }

      if (!response.ok) {
        throw new GitHubApiError({
          code: "UPSTREAM_ERROR",
          statusCode: response.status,
          message: `Unexpected GitHub API error (${response.status})`,
          rateLimit: rateLimit ?? undefined,
        });
      }

      const payload: unknown = await response.json();
      if (!Array.isArray(payload)) {
        throw new GitHubApiError({
          code: "UPSTREAM_ERROR",
          statusCode: 502,
          message: "Unexpected response format from GitHub API",
          rateLimit: rateLimit ?? undefined,
        });
      }

      return {
        username,
        events: payload as RawGitHubEvent[],
        rateLimit,
      };
    } catch (error) {
      clearTimeout(timer);

      if (error instanceof GitHubApiError) {
        // Non-retryable client/rate-limit errors are thrown immediately
        if (error.code !== "UPSTREAM_ERROR" || attempt >= maxRetries) {
          throw error;
        }
        lastError = error;
        await sleepFn(getRetryDelayMs(attempt, baseDelayMs));
        continue;
      }

      lastError = error;
      if (attempt < maxRetries) {
        await sleepFn(getRetryDelayMs(attempt, baseDelayMs));
        continue;
      }

      if (isAbortError(error)) {
        throw new GitHubApiError({
          code: "TIMEOUT",
          statusCode: 504,
          message: `GitHub API request timed out after ${timeoutMs}ms (retried ${maxRetries} times).`,
          cause: error,
        });
      }

      throw new GitHubApiError({
        code: "NETWORK_ERROR",
        statusCode: 502,
        message: "Unable to reach the GitHub API due to a network error.",
        details: error instanceof Error ? error.message : String(error),
        cause: error,
      });
    }
  }

  if (lastError instanceof GitHubApiError) {
    throw lastError;
  }

  throw new GitHubApiError({
    code: "NETWORK_ERROR",
    statusCode: 502,
    message: "Failed to fetch user events from GitHub.",
    cause: lastError,
  });
}
