"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Clock, RefreshCw, UserX, WifiOff } from "lucide-react";
import type { ApiErrorPayload } from "@/types/github";
import { formatCountdown } from "@/lib/utils/time";

interface ErrorBannerProps {
  error: ApiErrorPayload["error"];
  onRetry?: () => void;
}

export function ErrorBanner({ error, onRetry }: ErrorBannerProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (error.code !== "RATE_LIMIT_EXCEEDED" || !error.resetAt) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [error.code, error.resetAt]);

  const liveCountdown = error.resetAt
    ? formatCountdown(error.resetAt, nowMs)
    : error.countdown;

  const isRateLimit = error.code === "RATE_LIMIT_EXCEEDED";
  const isNotFound = error.code === "USER_NOT_FOUND";
  const isNetwork =
    error.code === "TIMEOUT" ||
    error.code === "NETWORK_ERROR" ||
    error.code === "UPSTREAM_ERROR";

  const Icon = isNotFound
    ? UserX
    : isRateLimit
    ? Clock
    : isNetwork
    ? WifiOff
    : AlertTriangle;

  const toneClasses = isRateLimit
    ? "border-amber-300 bg-amber-50 text-amber-950"
    : "border-rose-300 bg-rose-50 text-rose-950";

  const iconWrapClasses = isRateLimit ? "bg-amber-100" : "bg-rose-100";
  const iconClasses = isRateLimit ? "text-amber-700" : "text-rose-700";

  return (
    <div
      role="alert"
      className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${toneClasses}`}
    >
      <div className="flex items-start gap-3">
        <div className={`mt-0.5 rounded-xl p-2 ${iconWrapClasses}`}>
          <Icon className={`h-5 w-5 ${iconClasses}`} />
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">
              {isNotFound
                ? "User not found"
                : isRateLimit
                ? "API rate limit exceeded"
                : error.message}
            </h3>
            <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
              {error.code}
            </span>
          </div>

          <p className="text-xs opacity-90">
            {isRateLimit && liveCountdown
              ? `GitHub rate limit exhausted. Resets in ${liveCountdown}. Add a GITHUB_TOKEN to .env to raise the limit from 60 to 5,000 requests/hour.`
              : error.details ?? error.message}
          </p>
        </div>
      </div>

      {onRetry && (isNetwork || (isRateLimit && liveCountdown === "now")) && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50 sm:self-center"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
