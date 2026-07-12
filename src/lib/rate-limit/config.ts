/**
 * Configurable API rate-limit thresholds.
 * All values come from env with production-safe defaults.
 */

export type RateLimitClass =
  | "auth"
  | "public"
  | "authenticated"
  | "gps"
  | "polling";

export type ClassLimitConfig = {
  /** Max requests allowed in the window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
};

export type AuthBackoffConfig = {
  /** Failures allowed before backoff starts. */
  maxAttempts: number;
  /** Initial backoff after the first lockout threshold (ms). */
  baseMs: number;
  /** Cap for exponential backoff (ms). */
  maxMs: number;
};

function envInt(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw == null || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

function envBool(key: string, fallback: boolean): boolean {
  const raw = process.env[key];
  if (raw == null || raw.trim() === "") return fallback;
  const v = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(v)) return true;
  if (["0", "false", "no", "off"].includes(v)) return false;
  return fallback;
}

/** Master switch — set RATE_LIMIT_ENABLED=false to disable entirely. */
export function isRateLimitEnabled(): boolean {
  return envBool("RATE_LIMIT_ENABLED", true);
}

/**
 * Sane defaults:
 * - auth: strict (login / reset / activate / MFA)
 * - public: moderate (unauthenticated APIs)
 * - authenticated: loose (normal app/website use)
 * - gps: dedicated bucket for location pings
 * - polling: live GPS / notification refresh style GETs
 */
export function getClassLimits(): Record<RateLimitClass, ClassLimitConfig> {
  return {
    auth: {
      limit: envInt("RATE_LIMIT_AUTH_MAX", 20),
      windowMs: envInt("RATE_LIMIT_AUTH_WINDOW_MS", 15 * 60_000),
    },
    public: {
      limit: envInt("RATE_LIMIT_PUBLIC_MAX", 60),
      windowMs: envInt("RATE_LIMIT_PUBLIC_WINDOW_MS", 60_000),
    },
    authenticated: {
      limit: envInt("RATE_LIMIT_AUTHENTICATED_MAX", 300),
      windowMs: envInt("RATE_LIMIT_AUTHENTICATED_WINDOW_MS", 60_000),
    },
    gps: {
      limit: envInt("RATE_LIMIT_GPS_MAX", 120),
      windowMs: envInt("RATE_LIMIT_GPS_WINDOW_MS", 60_000),
    },
    polling: {
      limit: envInt("RATE_LIMIT_POLLING_MAX", 180),
      windowMs: envInt("RATE_LIMIT_POLLING_WINDOW_MS", 60_000),
    },
  };
}

export function getAuthBackoffConfig(): AuthBackoffConfig {
  return {
    maxAttempts: envInt("RATE_LIMIT_AUTH_BACKOFF_ATTEMPTS", 5),
    baseMs: envInt("RATE_LIMIT_AUTH_BACKOFF_BASE_MS", 2_000),
    maxMs: envInt("RATE_LIMIT_AUTH_BACKOFF_MAX_MS", 15 * 60_000),
  };
}
