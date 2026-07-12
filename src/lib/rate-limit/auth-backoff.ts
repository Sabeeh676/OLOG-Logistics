import { ApiError } from "@/lib/api/errors";
import { getAuthBackoffConfig, isRateLimitEnabled } from "@/lib/rate-limit/config";
import {
  clearBackoff,
  getBackoff,
  setBackoff,
} from "@/lib/rate-limit/store";

function normalizeAccount(account: string): string {
  return account.trim().toLowerCase();
}

function accountKey(account: string): string {
  return `auth:account:${normalizeAccount(account)}`;
}

function ipAuthKey(ip: string): string {
  return `auth:ip:${ip}`;
}

function computeBackoffMs(failures: number, baseMs: number, maxMs: number): number {
  if (failures <= 0) return 0;
  const exp = Math.min(failures - 1, 20);
  return Math.min(maxMs, baseMs * 2 ** exp);
}

/**
 * Per-account + per-IP exponential backoff for auth routes.
 * Soft delay only — never a permanent lockout.
 */
export function assertAuthBackoffAllowed(input: {
  ip: string;
  account?: string | null;
}): void {
  if (!isRateLimitEnabled()) return;

  const now = Date.now();
  const keys = [ipAuthKey(input.ip)];
  if (input.account) {
    keys.push(accountKey(input.account));
  }

  let retryAfterSec = 0;
  for (const key of keys) {
    const state = getBackoff(key);
    if (state.blockedUntil > now) {
      retryAfterSec = Math.max(
        retryAfterSec,
        Math.ceil((state.blockedUntil - now) / 1000)
      );
    }
  }

  if (retryAfterSec > 0) {
    throw new ApiError(429, "Too many authentication attempts. Please wait and try again.", {
      code: "AUTH_BACKOFF",
      retryAfter: retryAfterSec,
    });
  }
}

/** Call after a failed login / MFA / forgot-password attempt. */
export function recordAuthFailure(input: {
  ip: string;
  account?: string | null;
}): void {
  if (!isRateLimitEnabled()) return;

  const cfg = getAuthBackoffConfig();
  const now = Date.now();
  const keys = [ipAuthKey(input.ip)];
  if (input.account) {
    keys.push(accountKey(input.account));
  }

  for (const key of keys) {
    const prev = getBackoff(key);
    const failures = prev.failures + 1;
    let blockedUntil = prev.blockedUntil > now ? prev.blockedUntil : 0;

    if (failures >= cfg.maxAttempts) {
      const over = failures - cfg.maxAttempts + 1;
      blockedUntil = now + computeBackoffMs(over, cfg.baseMs, cfg.maxMs);
    }

    setBackoff(key, { failures, blockedUntil });
  }
}

/** Call after a successful authentication. */
export function clearAuthFailures(input: {
  ip: string;
  account?: string | null;
}): void {
  if (!isRateLimitEnabled()) return;
  clearBackoff(ipAuthKey(input.ip));
  if (input.account) {
    clearBackoff(accountKey(input.account));
  }
}
