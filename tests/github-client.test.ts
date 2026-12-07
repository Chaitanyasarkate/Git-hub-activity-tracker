import { describe, expect, it, vi } from "vitest";
import {
  fetchUserEvents,
  parseRateLimitHeaders,
  validateGitHubUsername,
} from "@/lib/github/client";
import { GitHubApiError } from "@/lib/github/errors";

describe("validateGitHubUsername", () => {
  it("normalizes valid usernames to lowercase", () => {
    expect(validateGitHubUsername("  OctoCat  ")).toBe("octocat");
    expect(validateGitHubUsername("torvalds-123")).toBe("torvalds-123");
  });

  it("rejects empty, leading-hyphen, or double-hyphen usernames", () => {
    expect(() => validateGitHubUsername("")).toThrow(GitHubApiError);
    expect(() => validateGitHubUsername("-octocat")).toThrow(GitHubApiError);
    expect(() => validateGitHubUsername("octocat-")).toThrow(GitHubApiError);
    expect(() => validateGitHubUsername("octo--cat")).toThrow(GitHubApiError);
    expect(() => validateGitHubUsername("octo cat")).toThrow(GitHubApiError);
  });
});

describe("parseRateLimitHeaders", () => {
  it("extracts limit, remaining, used, and resetAt from GitHub headers", () => {
    const headers = new Headers({
      "x-ratelimit-limit": "5000",
      "x-ratelimit-remaining": "4982",
      "x-ratelimit-used": "18",
      "x-ratelimit-reset": "1800000000",
    });

    const parsed = parseRateLimitHeaders(headers, true);
    expect(parsed).toEqual({
      limit: 5000,
      remaining: 4982,
      used: 18,
      resetAt: 1800000000,
      resetAtIso: new Date(1800000000 * 1000).toISOString(),
      authenticated: true,
    });
  });

  it("returns null when rate-limit headers are absent", () => {
    expect(parseRateLimitHeaders(new Headers(), false)).toBeNull();
  });
});

describe("fetchUserEvents", () => {
  it("sends required GitHub headers and optional bearer token", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers["User-Agent"]).toBe("github-activity-tracker");
      expect(headers["Accept"]).toBe("application/vnd.github+json");
      expect(headers["Authorization"]).toBe("Bearer secret-token");

      return new Response(JSON.stringify([{ id: "1", type: "WatchEvent", created_at: "2026-12-01T00:00:00Z" }]), {
        status: 200,
        headers: {
          "x-ratelimit-limit": "5000",
          "x-ratelimit-remaining": "4999",
          "x-ratelimit-reset": "1800000000",
        },
      });
    });

    const result = await fetchUserEvents("octocat", {
      token: "secret-token",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(result.username).toBe("octocat");
    expect(result.events).toHaveLength(1);
    expect(result.rateLimit?.limit).toBe(5000);
    expect(result.rateLimit?.authenticated).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws USER_NOT_FOUND on 404 without retrying", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 404 }));

    await expect(
      fetchUserEvents("does-not-exist-user", {
        fetchImpl: fetchMock as unknown as typeof fetch,
        maxRetries: 2,
      })
    ).rejects.toMatchObject({
      code: "USER_NOT_FOUND",
      statusCode: 404,
      message: "User not found",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws RATE_LIMIT_EXCEEDED with countdown on 403/429 without retrying", async () => {
    const futureReset = Math.floor(Date.now() / 1000) + 125;
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ message: "API rate limit exceeded" }), {
          status: 403,
          headers: {
            "x-ratelimit-limit": "60",
            "x-ratelimit-remaining": "0",
            "x-ratelimit-reset": String(futureReset),
          },
        })
    );

    try {
      await fetchUserEvents("octocat", {
        fetchImpl: fetchMock as unknown as typeof fetch,
        maxRetries: 2,
      });
      throw new Error("Expected rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(GitHubApiError);
      const apiErr = error as GitHubApiError;
      expect(apiErr.code).toBe("RATE_LIMIT_EXCEEDED");
      expect(apiErr.statusCode).toBe(403);
      expect(apiErr.message).toMatch(/API rate limit exceeded\. Resets in/);
      expect(apiErr.rateLimit?.remaining).toBe(0);
    }

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries on transient 502 errors and succeeds on recovery", async () => {
    let calls = 0;
    const fetchMock = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        return new Response("Bad Gateway", { status: 502 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    const sleepMock = vi.fn(async () => {});

    const result = await fetchUserEvents("octocat", {
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleepImpl: sleepMock,
      maxRetries: 2,
      baseDelayMs: 10,
    });

    expect(result.events).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sleepMock).toHaveBeenCalledTimes(1);
  });

  it("retries timeouts and throws TIMEOUT after maxRetries", async () => {
    const fetchMock = vi.fn(async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    });
    const sleepMock = vi.fn(async () => {});

    await expect(
      fetchUserEvents("octocat", {
        fetchImpl: fetchMock as unknown as typeof fetch,
        sleepImpl: sleepMock,
        maxRetries: 2,
        timeoutMs: 50,
        baseDelayMs: 5,
      })
    ).rejects.toMatchObject({
      code: "TIMEOUT",
      statusCode: 504,
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(sleepMock).toHaveBeenCalledTimes(2);
  });
});
