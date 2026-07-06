import type { NextRequest } from "next/server";
import { CSRF_COOKIE, CSRF_HEADER } from "@/lib/auth/constants";

export function generateCsrfToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function csrfCookieOptions(maxAgeSeconds: number) {
  const appUrl = process.env.APP_URL ?? "";
  const secure =
    !appUrl.startsWith("http://") && process.env.NODE_ENV === "production";

  return {
    httpOnly: false,
    secure,
    sameSite: "strict" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function isCsrfExemptApi(pathname: string): boolean {
  const exempt = [
    "/api/v1/auth/login",
    "/api/v1/auth/logout",
    "/api/v1/auth/activate",
    "/api/v1/auth/mfa/verify",
    "/api/v1/auth/forgot-password",
    "/api/v1/auth/change-password-required",
    "/api/v1/health",
    "/api/v1/cron",
  ];
  return exempt.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function isMutationMethod(method: string): boolean {
  return ["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase());
}

export function hasBearerAuthorization(request: NextRequest): boolean {
  const authHeader = request.headers.get("authorization");
  return Boolean(authHeader?.startsWith("Bearer "));
}

export function validateCsrfToken(request: NextRequest): boolean {
  if (hasBearerAuthorization(request)) {
    return true;
  }

  const cookieToken = request.cookies.get(CSRF_COOKIE)?.value;
  const headerToken = request.headers.get(CSRF_HEADER);

  if (!cookieToken || !headerToken) {
    return false;
  }

  return cookieToken === headerToken;
}
