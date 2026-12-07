import { describe, expect, it, vi } from "vitest";
import { MemoryCache } from "@/lib/cache/memory";
import {
  eventsCacheKey,
  ResilientCacheService,
  type CacheAdapter,
} from "@/lib/cache/cache";

describe("MemoryCache", () => {
  it("stores values and expires them after TTL", () => {
    vi.useFakeTimers();
    const cache = new MemoryCache();
    cache.set("k1", JSON.stringify({ ok: true }), 10);

    expect(cache.get("k1")).toBe('{"ok":true}');

    vi.advanceTimersByTime(10_001);
    expect(cache.get("k1")).toBeNull();
    vi.useRealTimers();
  });

  it("evicts oldest entry when maxEntries is exceeded", () => {
    const cache = new MemoryCache(2);
    cache.set("a", "1", 60);
    cache.set("b", "2", 60);
    cache.set("c", "3", 60);

    expect(cache.get("a")).toBeNull();
    expect(cache.get("b")).toBe("2");
    expect(cache.get("c")).toBe("3");
  });
});

describe("ResilientCacheService", () => {
  it("formats cache keys consistently", () => {
    expect(eventsCacheKey("  OctoCat ")).toBe("github:events:octocat");
  });

  it("falls back to in-memory cache when primary Redis adapter fails", async () => {
    const failingPrimary: CacheAdapter = {
      backend: "redis",
      get: vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
      set: vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
      del: vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
    };

    const service = new ResilientCacheService(failingPrimary);

    const setBackend = await service.setJson(
      "github:events:octocat",
      [{ id: "1" }],
      300
    );
    expect(setBackend).toBe("memory");

    const loaded = await service.getJson<{ id: string }[]>(
      "github:events:octocat"
    );
    expect(loaded.backend).toBe("memory");
    expect(loaded.data).toEqual([{ id: "1" }]);

    await service.invalidate("github:events:octocat");
    const afterDelete = await service.getJson<{ id: string }[]>(
      "github:events:octocat"
    );
    expect(afterDelete.data).toBeNull();
  });
});
