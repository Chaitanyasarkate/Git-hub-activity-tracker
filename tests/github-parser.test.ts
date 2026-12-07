import { describe, expect, it } from "vitest";
import { normalizeGitHubEvent, normalizeGitHubEvents } from "@/lib/github/parser";
import type { RawGitHubEvent } from "@/types/github";

describe("normalizeGitHubEvent", () => {
  it("parses PushEvent with commits and strips refs/heads/", () => {
    const raw: RawGitHubEvent = {
      id: "1001",
      type: "PushEvent",
      actor: { id: 1, login: "octocat" },
      repo: { id: 10, name: "octocat/hello-world" },
      created_at: "2026-12-01T10:00:00Z",
      payload: {
        ref: "refs/heads/feature/auth",
        size: 2,
        commits: [
          { sha: "abcdef1234567890", message: "feat: add oauth flow\n\ndetails" },
          { sha: "1234567890abcdef", message: "test: add unit tests" },
        ],
      },
    };

    const event = normalizeGitHubEvent(raw);
    expect(event.kind).toBe("push");
    if (event.kind !== "push") throw new Error("Expected push");

    expect(event.branch).toBe("feature/auth");
    expect(event.commitCount).toBe(2);
    expect(event.commits).toHaveLength(2);
    expect(event.commits[0].shortSha).toBe("abcdef1");
    expect(event.commits[0].url).toBe(
      "https://github.com/octocat/hello-world/commit/abcdef1234567890"
    );
    expect(event.title).toBe("Pushed 2 commits to feature/auth");
    expect(event.subtitle).toBe("feat: add oauth flow");
  });

  it("falls back to payload.size on PushEvent when commits array is omitted", () => {
    const raw: RawGitHubEvent = {
      id: "1002",
      type: "PushEvent",
      actor: { id: 1, login: "octocat" },
      repo: { id: 10, name: "octocat/hello-world" },
      created_at: "2026-12-01T10:00:00Z",
      payload: {
        ref: "refs/heads/main",
        size: 4,
      },
    };

    const event = normalizeGitHubEvent(raw);
    expect(event.kind).toBe("push");
    if (event.kind !== "push") throw new Error("Expected push");
    expect(event.commitCount).toBe(4);
    expect(event.commits).toHaveLength(0);
    expect(event.title).toBe("Pushed 4 commits to main");
  });

  it("detects opened, closed, and merged PullRequestEvent accurately", () => {
    const openedRaw: RawGitHubEvent = {
      id: "2001",
      type: "PullRequestEvent",
      actor: { id: 1, login: "octocat" },
      repo: { id: 10, name: "octocat/hello-world" },
      created_at: "2026-12-01T11:00:00Z",
      payload: {
        action: "opened",
        number: 42,
        pull_request: {
          title: "Improve rate limiter",
          html_url: "https://github.com/octocat/hello-world/pull/42",
          merged: false,
        },
      },
    };

    const mergedRaw: RawGitHubEvent = {
      ...openedRaw,
      id: "2002",
      payload: {
        action: "closed",
        number: 42,
        pull_request: {
          title: "Improve rate limiter",
          html_url: "https://github.com/octocat/hello-world/pull/42",
          merged: true,
        },
      },
    };

    const closedRaw: RawGitHubEvent = {
      ...openedRaw,
      id: "2003",
      payload: {
        action: "closed",
        number: 43,
        pull_request: {
          title: "Stale draft",
          html_url: "https://github.com/octocat/hello-world/pull/43",
          merged: false,
        },
      },
    };

    const opened = normalizeGitHubEvent(openedRaw);
    const merged = normalizeGitHubEvent(mergedRaw);
    const closed = normalizeGitHubEvent(closedRaw);

    expect(opened.kind).toBe("pull_request");
    expect(merged.kind).toBe("pull_request");
    expect(closed.kind).toBe("pull_request");

    if (
      opened.kind !== "pull_request" ||
      merged.kind !== "pull_request" ||
      closed.kind !== "pull_request"
    ) {
      throw new Error("Expected pull_request");
    }

    expect(opened.action).toBe("opened");
    expect(opened.title).toBe("Opened pull request #42");
    expect(merged.action).toBe("merged");
    expect(merged.title).toBe("Merged pull request #42");
    expect(closed.action).toBe("closed");
    expect(closed.title).toBe("Closed pull request #43");
  });

  it("parses IssuesEvent for opened and closed actions", () => {
    const raw: RawGitHubEvent = {
      id: "3001",
      type: "IssuesEvent",
      actor: { id: 1, login: "octocat" },
      repo: { id: 10, name: "octocat/hello-world" },
      created_at: "2026-12-01T12:00:00Z",
      payload: {
        action: "opened",
        issue: {
          number: 99,
          title: "Redis connection timeout",
          html_url: "https://github.com/octocat/hello-world/issues/99",
        },
      },
    };

    const event = normalizeGitHubEvent(raw);
    expect(event.kind).toBe("issues");
    if (event.kind !== "issues") throw new Error("Expected issues");
    expect(event.action).toBe("opened");
    expect(event.issueNumber).toBe(99);
    expect(event.issueTitle).toBe("Redis connection timeout");
    expect(event.title).toBe("Opened issue #99");
  });

  it("parses WatchEvent as starred repository", () => {
    const raw: RawGitHubEvent = {
      id: "4001",
      type: "WatchEvent",
      actor: { id: 1, login: "octocat" },
      repo: { id: 11, name: "vercel/next.js" },
      created_at: "2026-12-01T13:00:00Z",
      payload: { action: "started" },
    };

    const event = normalizeGitHubEvent(raw);
    expect(event.kind).toBe("watch");
    expect(event.title).toBe("Starred vercel/next.js");
  });

  it("parses CreateEvent and DeleteEvent for branch/tag/repository", () => {
    const createBranch: RawGitHubEvent = {
      id: "5001",
      type: "CreateEvent",
      actor: { id: 1, login: "octocat" },
      repo: { id: 10, name: "octocat/hello-world" },
      created_at: "2026-12-01T14:00:00Z",
      payload: { ref_type: "branch", ref: "release/v2" },
    };

    const deleteTag: RawGitHubEvent = {
      id: "5002",
      type: "DeleteEvent",
      actor: { id: 1, login: "octocat" },
      repo: { id: 10, name: "octocat/hello-world" },
      created_at: "2026-12-01T14:05:00Z",
      payload: { ref_type: "tag", ref: "v0.1.0" },
    };

    const [c, d] = normalizeGitHubEvents([createBranch, deleteTag]);
    expect(c.kind).toBe("create");
    expect(d.kind).toBe("delete");
    if (c.kind !== "create" || d.kind !== "delete") {
      throw new Error("Expected lifecycle events");
    }

    expect(c.refType).toBe("branch");
    expect(c.ref).toBe("release/v2");
    expect(c.title).toBe("Created branch release/v2");
    expect(d.refType).toBe("tag");
    expect(d.ref).toBe("v0.1.0");
    expect(d.title).toBe("Deleted tag v0.1.0");
  });

  it("handles fallback event types like ForkEvent and IssueCommentEvent", () => {
    const fork: RawGitHubEvent = {
      id: "6001",
      type: "ForkEvent",
      actor: { id: 1, login: "octocat" },
      repo: { id: 20, name: "facebook/react" },
      created_at: "2026-12-01T15:00:00Z",
      payload: {
        forkee: {
          full_name: "octocat/react",
          html_url: "https://github.com/octocat/react",
        },
      },
    };

    const comment: RawGitHubEvent = {
      id: "6002",
      type: "IssueCommentEvent",
      actor: { id: 1, login: "octocat" },
      repo: { id: 20, name: "facebook/react" },
      created_at: "2026-12-01T15:10:00Z",
      payload: {
        issue: { number: 123, title: "Concurrent rendering question" },
        comment: {
          body: "Thanks for reporting!",
          html_url: "https://github.com/facebook/react/issues/123#issuecomment-1",
        },
      },
    };

    const [forkEvent, commentEvent] = normalizeGitHubEvents([fork, comment]);
    expect(forkEvent.kind).toBe("other");
    expect(commentEvent.kind).toBe("other");
    expect(forkEvent.title).toBe("Forked facebook/react to octocat/react");
    expect(forkEvent.targetUrl).toBe("https://github.com/octocat/react");
    expect(commentEvent.title).toBe("Commented on #123");
    expect(commentEvent.subtitle).toBe("Concurrent rendering question");
  });
});
