import Redis from "ioredis";
import type { CacheBackend } from "@/types/github";
import { MemoryCache } from "@/lib/cache/memory";

export const EVENTS_CACHE_TTL_SECONDS = 300; // 5 minutes
export const RATE_LIMIT_CACHE_TTL_SECONDS = 3600; // 1 hour

export function eventsCacheKey(username: string): string {
  return `github:events:${username.trim().toLowerCase()}`;
}

export function rateLimitCacheKey(): string {
  return "github:ratelimit:latest";
}

export interface CacheAdapter {
  readonly backend: CacheBackend;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  del(key: string): Promise<void>;
}

class MemoryCacheAdapter implements CacheAdapter {
  public readonly backend: CacheBackend = "memory";
  private readonly cache = new MemoryCache();

  async get(key: string): Promise<string | null> {
    return this.cache.get(key);
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    this.cache.set(key, value, ttlSeconds);
  }

  async del(key: string): Promise<void> {
    this.cache.delete(key);
  }
}

class UpstashRestAdapter implements CacheAdapter {
  public readonly backend: CacheBackend = "upstash";
  private readonly url: string;
  private readonly token: string;

  constructor(url: string, token: string) {
    this.url = url.replace(/\/+$/, "");
    this.token = token;
  }

  private async command(args: (string | number)[]): Promise<unknown> {
    const response = await fetch(this.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`Upstash REST error (${response.status})`);
    }

    const data = (await response.json()) as { result?: unknown; error?: string };
    if (data.error) {
      throw new Error(data.error);
    }
    return data.result ?? null;
  }

  async get(key: string): Promise<string | null> {
    const result = await this.command(["GET", key]);
    return typeof result === "string" ? result : null;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.command(["SET", key, value, "EX", ttlSeconds]);
  }

  async del(key: string): Promise<void> {
    await this.command(["DEL", key]);
  }
}

class IoRedisAdapter implements CacheAdapter {
  public readonly backend: CacheBackend = "redis";
  private readonly client: Redis;

  constructor(redisUrl: string) {
    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 2500,
    });

    this.client.on("error", () => {
      // Errors are handled per-call with fallback to in-memory cache
    });
  }

  private async ensureConnected(): Promise<void> {
    if (this.client.status === "wait") {
      await this.client.connect();
    }
  }

  async get(key: string): Promise<string | null> {
    await this.ensureConnected();
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.ensureConnected();
    await this.client.set(key, value, "EX", ttlSeconds);
  }

  async del(key: string): Promise<void> {
    await this.ensureConnected();
    await this.client.del(key);
  }
}

export class ResilientCacheService {
  private readonly primary: CacheAdapter | null;
  private readonly fallback = new MemoryCacheAdapter();

  constructor(primary?: CacheAdapter | null) {
    if (primary !== undefined) {
      this.primary = primary;
      return;
    }

    const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
    const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
    const redisUrl = process.env.REDIS_URL?.trim();

    if (upstashUrl && upstashToken) {
      this.primary = new UpstashRestAdapter(upstashUrl, upstashToken);
    } else if (redisUrl) {
      this.primary = new IoRedisAdapter(redisUrl);
    } else {
      this.primary = null;
    }
  }

  async getJson<T>(
    key: string
  ): Promise<{ data: T | null; backend: CacheBackend }> {
    if (this.primary) {
      try {
        const raw = await this.primary.get(key);
        if (raw !== null) {
          return {
            data: JSON.parse(raw) as T,
            backend: this.primary.backend,
          };
        }
        return { data: null, backend: this.primary.backend };
      } catch {
        // Fall through to in-memory fallback
      }
    }

    const rawFallback = await this.fallback.get(key);
    return {
      data: rawFallback ? (JSON.parse(rawFallback) as T) : null,
      backend: "memory",
    };
  }

  async setJson<T>(
    key: string,
    value: T,
    ttlSeconds: number
  ): Promise<CacheBackend> {
    const serialized = JSON.stringify(value);

    if (this.primary) {
      try {
        await this.primary.set(key, serialized, ttlSeconds);
        return this.primary.backend;
      } catch {
        // Fall through to in-memory fallback
      }
    }

    await this.fallback.set(key, serialized, ttlSeconds);
    return "memory";
  }

  async invalidate(key: string): Promise<void> {
    await this.fallback.del(key);
    if (this.primary) {
      try {
        await this.primary.del(key);
      } catch {
        // Ignore primary errors during invalidation
      }
    }
  }

  configuredBackend(): CacheBackend {
    return this.primary ? this.primary.backend : "memory";
  }
}

const globalForCache = globalThis as unknown as {
  cacheService?: ResilientCacheService;
};

export function getCacheService(): ResilientCacheService {
  if (!globalForCache.cacheService) {
    globalForCache.cacheService = new ResilientCacheService();
  }
  return globalForCache.cacheService;
}
