import { NextResponse } from "next/server";

const DEV_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
const CHROME_EXTENSION_ORIGIN = /^chrome-extension:\/\//i;

function isAllowedOrigin(origin: string): boolean {
  if (CHROME_EXTENSION_ORIGIN.test(origin)) {
    return true;
  }
  return process.env.NODE_ENV !== "production" && DEV_ORIGIN_PATTERN.test(origin);
}

/** Shared OPTIONS handler for mobile/web/extension cross-origin API calls. */
export function handleOptionsRequest(request: Request): NextResponse {
  const origin = request.headers.get("origin");
  const headers = new Headers();

  if (origin && isAllowedOrigin(origin)) {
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
