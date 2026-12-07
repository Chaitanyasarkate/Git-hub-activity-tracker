import type { ApiErrorPayload, RateLimitInfo } from "@/types/github";
import { formatCountdown } from "@/lib/utils/time";

export type GitHubErrorCode =
  | "INVALID_USERNAME"
  | "USER_NOT_FOUND"
  | "RATE_LIMIT_EXCEEDED"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "UPSTREAM_ERROR";

export class GitHubApiError extends Error {
  public readonly code: GitHubErrorCode;
  public readonly statusCode: number;
  public readonly rateLimit?: RateLimitInfo;
  public readonly details?: string;

  constructor(params: {
    code: GitHubErrorCode;
    statusCode: number;
    message: string;
    rateLimit?: RateLimitInfo;
    details?: string;
    cause?: unknown;
  }) {
    super(params.message, { cause: params.cause });
    this.name = "GitHubApiError";
    this.code = params.code;
    this.statusCode = params.statusCode;
    this.rateLimit = params.rateLimit;
    this.details = params.details;
  }

  toPayload(nowMs: number = Date.now()): ApiErrorPayload {
    const countdown = this.rateLimit
      ? formatCountdown(this.rateLimit.resetAt, nowMs)
      : undefined;

    return {
      error: {
        code: this.code,
        message: this.message,
        details: this.details,
        resetAt: this.rateLimit?.resetAt,
        resetAtIso: this.rateLimit?.resetAtIso,
        countdown,
        rateLimit: this.rateLimit,
      },
    };
  }
}

export function createRateLimitError(
  statusCode: number,
  rateLimit?: RateLimitInfo,
  nowMs: number = Date.now()
): GitHubApiError {
  const countdown = rateLimit ? formatCountdown(rateLimit.resetAt, nowMs) : null;
  const message = countdown
    ? `API rate limit exceeded. Resets in ${countdown}.`
    : "API rate limit exceeded. Please wait before retrying or configure a GITHUB_TOKEN.";

  return new GitHubApiError({
    code: "RATE_LIMIT_EXCEEDED",
    statusCode,
    message,
    rateLimit,
    details: rateLimit
      ? `Limit ${rateLimit.limit}/hr (${rateLimit.remaining} remaining). Resets at ${rateLimit.resetAtIso}.`
      : undefined,
  });
}
