# GitHub User Activity Tracker

A full-stack Next.js (App Router) + TypeScript application that fetches, normalizes, caches, persists, and visualizes public GitHub user activity (`https://api.github.com/users/{username}/events`).

## Features

- **Resilient GitHub REST Client**:
  - Sends required headers (`User-Agent: github-activity-tracker`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`).
  - Optional `GITHUB_TOKEN` support in `.env` to upgrade rate limits from 60 to 5,000 requests/hour.
  - Parses `x-ratelimit-limit`, `x-ratelimit-remaining`, and `x-ratelimit-reset`.
  - Clean error states for `404` ("User not found"), `403`/`429` ("API rate limit exceeded" with live countdown), and automatic exponential backoff retries on network timeouts / `5xx` errors.
- **Typed Event Normalization**:
  - `PushEvent` (branch, commit count, expandable commit SHAs & messages)
  - `PullRequestEvent` (`opened`, `closed`, `merged`, `reopened`)
  - `IssuesEvent` (`opened`, `closed`, `reopened`)
  - `WatchEvent` (starred repositories)
  - `CreateEvent` / `DeleteEvent` (branches, tags, repositories)
  - Graceful fallbacks for `ForkEvent`, `IssueCommentEvent`, `PullRequestReviewEvent`, `ReleaseEvent`, etc.
- **Redis Caching + In-Memory Fallback**:
  - Caches raw events under `github:events:{username}` with a 5-minute TTL (`300s`).
  - Supports `REDIS_URL` (via `ioredis`), Upstash REST (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`), and automatic in-memory TTL fallback for local development.
  - Includes a **Force Refresh** toggle (`?refresh=true`) to bypass and invalidate the cache on demand.
- **SQLite Persistence (Prisma)**:
  - Stores searched usernames, avatars, aggregate activity metrics, search counts, and timestamps in SQLite (`prisma/dev.db`).
- **Interactive Dashboard**:
  - Search bar with quick sample developers and Force Refresh controls.
  - Quick Stats Row (Total Commits, Open PRs, Starred Repos, Active Repositories).
  - Recharts Activity Distribution visualization (Bar & Donut chart toggle).
  - Filterable Activity Timeline with category tabs, repo search, relative timestamps, expandable commits, and direct GitHub links.
  - Search History sidebar synced with SQLite.

## Getting Started

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and optionally add `GITHUB_TOKEN` or `REDIS_URL`.

3. **Initialize the SQLite database**:
   ```bash
   npx prisma generate
   npx prisma db push
   ```

4. **Run the development server**:
   ```bash
   npm run dev
   ```

5. **Run unit tests, typecheck, and production build**:
   ```bash
   npm test
   npm run typecheck
   npm run build
   ```
