import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { classifyApiPath, isRateLimitExempt } from "@/lib/rate-limit/classify";
import { getClientIp } from "@/lib/rate-limit/client-ip";
import {
  getClassLimits,
  isRateLimitEnabled,
  type RateLimitClass,
} from "@/lib/rate-limit/config";
import { consumeWindow } from "@/lib/rate-limit/store";

export type RateLimitDecision = {
  allowed: boolean;
  className: RateLimitClass;
  limit: number;
  remaining: number;
  retryAfterSec: number;
};

export function evaluateApiRateLimit(input: {
  pathname: string;
  ip: string;
  userId?: string | null;
}): RateLimitDecision | null {
  if (!isRateLimitEnabled() || isRateLimitExempt(input.pathname)) {
    return null;
  }

  const authenticated = Boolean(input.userId);
  const className = classifyApiPath(input.pathname, authenticated);
  const limits = getClassLimits()[className];

  const keys = [`rl:${className}:ip:${input.ip}`];
  if (input.userId) {
    keys.push(`rl:${className}:user:${input.userId}`);
  }

  let worst: RateLimitDecision = {
    allowed: true,
    className,
    limit: limits.limit,
    remaining: limits.limit,
    retryAfterSec: 0,
  };

  for (const key of keys) {
    const result = consumeWindow(key, limits.limit, limits.windowMs);
    if (!result.allowed) {
      return {
        allowed: false,
        className,
        limit: result.limit,
        remaining: 0,
        retryAfterSec: result.retryAfterSec,
      };
    }
    worst = {
      allowed: true,
      className,
      limit: result.limit,
      remaining: Math.min(worst.remaining, result.remaining),
      retryAfterSec: 0,
    };
  }

  return worst;
}

export function rateLimitHeaders(decision: RateLimitDecision): HeadersInit {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(decision.limit),
    "X-RateLimit-Remaining": String(decision.remaining),
    "X-RateLimit-Policy": decision.className,
  };
  if (!decision.allowed && decision.retryAfterSec > 0) {
    headers["Retry-After"] = String(decision.retryAfterSec);
  }
  return headers;
}

export function rateLimitedJsonResponse(decision: RateLimitDecision): NextResponse {
  return NextResponse.json(
    {
      error: "Too many requests. Please wait and try again.",
      code: "RATE_LIMITED",
      details: {
        code: "RATE_LIMITED",
        policy: decision.className,
        retryAfter: decision.retryAfterSec,
      },
    },
    {
      status: 429,
      headers: rateLimitHeaders(decision),
    }
  );
}

/** Apply middleware rate limits for /api/* requests. */
export function enforceMiddlewareRateLimit(
  request: NextRequest,
  userId?: string | null
): NextResponse | null {
  const decision = evaluateApiRateLimit({
    pathname: request.nextUrl.pathname,
    ip: getClientIp(request),
    userId,
  });

  if (!decision) return null;
  if (!decision.allowed) {
    return rateLimitedJsonResponse(decision);
  }

  return null;
}
