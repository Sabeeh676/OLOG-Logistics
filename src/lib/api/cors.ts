import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const DEV_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
const CHROME_EXTENSION_ORIGIN = /^chrome-extension:\/\//i;

function isAllowedOrigin(origin: string): boolean {
  if (CHROME_EXTENSION_ORIGIN.test(origin)) {
    return true;
  }

  if (process.env.NODE_ENV === "production") {
    return false;
  }

  return DEV_ORIGIN_PATTERN.test(origin);
}

export function applyApiCors(
  request: NextRequest,
  response: NextResponse
): NextResponse {
  const origin = request.headers.get("origin");
  if (!origin || !isAllowedOrigin(origin)) {
    return response;
  }

  response.headers.set("Access-Control-Allow-Origin", origin);
  response.headers.set(
    "Access-Control-Allow-Methods",
    "GET,POST,PUT,PATCH,DELETE,OPTIONS"
  );
  response.headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, x-tenant-id, x-csrf-token"
  );
  response.headers.set("Access-Control-Allow-Credentials", "true");
  response.headers.set("Vary", "Origin");

  return response;
}

export function handleApiCorsPreflight(request: NextRequest): NextResponse {
  return applyApiCors(request, new NextResponse(null, { status: 204 }));
}
