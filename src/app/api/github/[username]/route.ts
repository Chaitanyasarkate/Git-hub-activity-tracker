import { NextRequest, NextResponse } from "next/server";
import type {
  CacheMetadata,
  RateLimitInfo,
  RawGitHubEvent,
  UserActivityResponse,
} from "@/types/github";
import {
  EVENTS_CACHE_TTL_SECONDS,
  eventsCacheKey,
  getCacheService,
  RATE_LIMIT_CACHE_TTL_SECONDS,
  rateLimitCacheKey,
} from "@/lib/cache/cache";
import { recordUserSearch } from "@/lib/db/history";
import { fetchUserEvents, validateGitHubUsername } from "@/lib/github/client";
import { GitHubApiError } from "@/lib/github/errors";
import { normalizeGitHubEvents } from "@/lib/github/parser";
import { computeActivityStats } from "@/lib/github/stats";

interface EventsMetaCache {
  cachedAt: string;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ username: string }> }
) {
  const { username: rawUsername } = await context.params;
  const forceRefresh =
    request.nextUrl.searchParams.get("refresh") === "true" ||
    request.nextUrl.searchParams.get("forceRefresh") === "true";

  let username: string;
  try {
    username = validateGitHubUsername(rawUsername);
  } catch (error) {
    if (error instanceof GitHubApiError) {
      return NextResponse.json(error.toPayload(), { status: error.statusCode });
    }
    return NextResponse.json(
      { error: { code: "INVALID_USERNAME", message: "Invalid username" } },
      { status: 400 }
    );
  }

  const cache = getCacheService();
  const key = eventsCacheKey(username);
  const metaKey = `${key}:meta`;

  try {
    let rawEvents: RawGitHubEvent[] | null = null;
    let rateLimit: RateLimitInfo | null = null;
    let cacheMeta: CacheMetadata;

    if (forceRefresh) {
      await Promise.all([cache.invalidate(key), cache.invalidate(metaKey)]);
    } else {
      const cached = await cache.getJson<RawGitHubEvent[]>(key);
      if (cached.data && Array.isArray(cached.data)) {
        rawEvents = cached.data;
        const [cachedMeta, cachedRateLimit] = await Promise.all([
          cache.getJson<EventsMetaCache>(metaKey),
          cache.getJson<RateLimitInfo>(rateLimitCacheKey()),
        ]);
        rateLimit = cachedRateLimit.data;
        cacheMeta = {
          status: "HIT",
          backend: cached.backend,
          key,
          ttlSeconds: EVENTS_CACHE_TTL_SECONDS,
          cachedAt: cachedMeta.data?.cachedAt ?? new Date().toISOString(),
        };
      }
    }

    if (!rawEvents) {
      const result = await fetchUserEvents(username);
      rawEvents = result.events;
      rateLimit = result.rateLimit;
      const nowIso = new Date().toISOString();

      const backend = await cache.setJson(
        key,
        rawEvents,
        EVENTS_CACHE_TTL_SECONDS
      );
      await Promise.all([
        cache.setJson<EventsMetaCache>(
          metaKey,
          { cachedAt: nowIso },
          EVENTS_CACHE_TTL_SECONDS
        ),
        rateLimit
          ? cache.setJson(
              rateLimitCacheKey(),
              rateLimit,
              RATE_LIMIT_CACHE_TTL_SECONDS
            )
          : Promise.resolve(),
      ]);

      cacheMeta = {
        status: forceRefresh ? "BYPASS" : "MISS",
        backend,
        key,
        ttlSeconds: EVENTS_CACHE_TTL_SECONDS,
        cachedAt: nowIso,
      };
    }

    const events = normalizeGitHubEvents(rawEvents);
    const stats = computeActivityStats(events);
    const firstActor = events[0]?.actor ?? null;
    const actor = firstActor ?? {
      login: username,
      avatarUrl: `https://avatars.githubusercontent.com/${encodeURIComponent(username)}`,
      profileUrl: `https://github.com/${encodeURIComponent(username)}`,
    };

    await recordUserSearch({
      username,
      avatarUrl: actor.avatarUrl,
      stats,
    });

    const responseBody: UserActivityResponse = {
      username,
      actor,
      events,
      stats,
      rateLimit,
      cache: cacheMeta!,
    };

    return NextResponse.json(responseBody, {
      status: 200,
      headers: {
        "X-Cache": cacheMeta!.status,
        "X-Cache-Backend": cacheMeta!.backend,
      },
    });
  } catch (error) {
    if (error instanceof GitHubApiError) {
      if (error.rateLimit) {
        await cache.setJson(
          rateLimitCacheKey(),
          error.rateLimit,
          RATE_LIMIT_CACHE_TTL_SECONDS
        );
      }
      return NextResponse.json(error.toPayload(), { status: error.statusCode });
    }

    console.error("[API] Unexpected error fetching GitHub events:", error);
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected server error occurred while fetching GitHub activity.",
        },
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ username: string }> }
) {
  const { username: rawUsername } = await context.params;
  try {
    const username = validateGitHubUsername(rawUsername);
    const cache = getCacheService();
    const key = eventsCacheKey(username);
    await Promise.all([cache.invalidate(key), cache.invalidate(`${key}:meta`)]);

    return NextResponse.json({ invalidated: true, key });
  } catch (error) {
    if (error instanceof GitHubApiError) {
      return NextResponse.json(error.toPayload(), { status: error.statusCode });
    }
    return NextResponse.json(
      { error: { code: "INVALID_USERNAME", message: "Invalid username" } },
      { status: 400 }
    );
  }
}
