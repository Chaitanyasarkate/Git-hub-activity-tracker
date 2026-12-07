"use client";

import React, { useEffect, useState } from "react";
import { Database, Gauge, ShieldCheck, ShieldAlert } from "lucide-react";
import type { CacheMetadata, RateLimitInfo } from "@/types/github";
import { formatCountdown } from "@/lib/utils/time";

interface RateLimitIndicatorProps {
  rateLimit: RateLimitInfo | null;
  cache: CacheMetadata | null;
  githubTokenConfigured?: boolean;
}

export function RateLimitIndicator({
  rateLimit,
  cache,
  githubTokenConfigured,
}: RateLimitIndicatorProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!rateLimit?.resetAt) return;
    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [rateLimit?.resetAt]);

  const remainingPct =
    rateLimit && rateLimit.limit > 0
      ? Math.round((rateLimit.remaining / rateLimit.limit) * 100)
      : null;

  const isLow =
    rateLimit !== null && rateLimit.remaining <= Math.max(5, rateLimit.limit * 0.1);

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {cache && (
        <div
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
          title={`Cache key: ${cache.key} (TTL ${cache.ttlSeconds}s)`}
        >
          <Database className="h-3.5 w-3.5 text-cyan-600" />
          <span className="text-slate-500">Cache:</span>
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
              cache.status === "HIT"
                ? "bg-emerald-50 text-emerald-700"
                : cache.status === "BYPASS"
                ? "bg-amber-50 text-amber-700"
                : "bg-sky-50 text-sky-700"
            }`}
          >
            {cache.status}
          </span>
          <span className="font-mono text-[11px] text-slate-500">
            ({cache.backend})
          </span>
        </div>
      )}

      {rateLimit ? (
        <div
          className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs ${
            isLow
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          <Gauge
            className={`h-3.5 w-3.5 ${
              isLow ? "text-amber-600" : "text-emerald-600"
            }`}
          />
          <span className="font-mono">
            {rateLimit.remaining.toLocaleString()}/
            {rateLimit.limit.toLocaleString()}
          </span>
          {remainingPct !== null && (
            <span className="text-slate-500">({remainingPct}%)</span>
          )}
          {rateLimit.resetAt > 0 && (
            <span className="hidden text-slate-500 sm:inline">
              · resets in{" "}
              <span className="font-mono text-slate-800">
                {formatCountdown(rateLimit.resetAt, nowMs)}
              </span>
            </span>
          )}
        </div>
      ) : (
        <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600">
          {githubTokenConfigured ? (
            <>
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Token configured (5,000 req/hr)</span>
            </>
          ) : (
            <>
              <ShieldAlert className="h-3.5 w-3.5 text-slate-500" />
              <span>Public API (60 req/hr)</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
