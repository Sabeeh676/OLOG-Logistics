import type { RateLimitClass } from "@/lib/rate-limit/config";

/** Paths that skip rate limiting (health probes, cron with secret, logout). */
export function isRateLimitExempt(pathname: string): boolean {
  if (pathname === "/api/v1/health" || pathname.startsWith("/api/v1/health/")) {
    return true;
  }
  if (pathname.startsWith("/api/v1/cron")) {
    return true;
  }
  if (pathname === "/api/v1/auth/logout") {
    return true;
  }
  return false;
}

const AUTH_PREFIXES = [
  "/api/v1/auth/login",
  "/api/v1/auth/forgot-password",
  "/api/v1/auth/activate",
  "/api/v1/auth/mfa/verify",
  "/api/v1/auth/change-password-required",
  "/api/v1/auth/oauth",
] as const;

const GPS_PREFIXES = [
  "/api/v1/mobile/location",
] as const;

/** High-frequency authenticated GETs that should not share the tight general bucket. */
const POLLING_PREFIXES = [
  "/api/v1/gps/live",
  "/api/v1/gps/history",
  "/api/v1/notifications",
  "/api/v1/mobile/home",
  "/api/v1/mobile/activity",
] as const;

function matchesPrefix(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix)
  );
}

export function classifyApiPath(
  pathname: string,
  authenticated: boolean
): RateLimitClass {
  if (matchesPrefix(pathname, AUTH_PREFIXES)) {
    return "auth";
  }

  if (matchesPrefix(pathname, GPS_PREFIXES)) {
    return "gps";
  }

  if (matchesPrefix(pathname, POLLING_PREFIXES)) {
    return "polling";
  }

  if (authenticated) {
    return "authenticated";
  }

  return "public";
}
