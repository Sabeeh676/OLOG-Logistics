import type { NextRequest } from "next/server";

function firstForwardedIp(value: string | null): string | null {
  if (!value) return null;
  const ip = value.split(",")[0]?.trim();
  return ip || null;
}

export function getClientIpFromHeaders(headers: Headers): string {
  return (
    firstForwardedIp(headers.get("x-forwarded-for")) ??
    firstForwardedIp(headers.get("x-real-ip")) ??
    firstForwardedIp(headers.get("cf-connecting-ip")) ??
    "unknown"
  );
}

export function getClientIp(request: NextRequest | Request): string {
  return getClientIpFromHeaders(request.headers);
}
