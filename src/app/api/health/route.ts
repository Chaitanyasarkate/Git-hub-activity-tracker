import { NextResponse } from "next/server";
import type { RateLimitInfo } from "@/types/github";
import { getCacheService, rateLimitCacheKey } from "@/lib/cache/cache";
import { prisma } from "@/lib/db/prisma";

export async function GET() {
  const cache = getCacheService();
  let dbConnected = false;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbConnected = true;
  } catch {
    dbConnected = false;
  }

  const cachedRateLimit = await cache.getJson<RateLimitInfo>(
    rateLimitCacheKey()
  );

  return NextResponse.json({
    status: "ok",
    cacheBackend: cache.configuredBackend(),
    databaseConnected: dbConnected,
    githubTokenConfigured: Boolean(process.env.GITHUB_TOKEN?.trim()),
    rateLimit: cachedRateLimit.data,
  });
}
