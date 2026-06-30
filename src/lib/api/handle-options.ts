import { NextResponse } from "next/server";

const DEV_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

/** Shared OPTIONS handler for mobile/web cross-origin API calls in development. */
export function handleOptionsRequest(request: Request): NextResponse {
  const origin = request.headers.get("origin");
  const headers = new Headers();

  if (
    process.env.NODE_ENV !== "production" &&
    origin &&
    DEV_ORIGIN_PATTERN.test(origin)
  ) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set(
      "Access-Control-Allow-Methods",
      "GET,POST,PUT,PATCH,DELETE,OPTIONS"
    );
    headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, x-tenant-id, x-csrf-token"
    );
    headers.set("Access-Control-Max-Age", "86400");
    headers.set("Vary", "Origin");
  }

  return new NextResponse(null, { status: 204, headers });
}
