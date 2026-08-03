import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { canUserAccessRoute } from "@/lib/auth/permissions";
import {
  isCsrfExemptApi,
  isMutationMethod,
  validateCsrfToken,
} from "@/lib/auth/csrf";
import {
  isMobileAppRole,
  isMobileClientRequest,
  MOBILE_APP_ACCESS_DENIED_MESSAGE,
} from "@/lib/auth/mobile-access";
import type { AuthSession } from "@/lib/auth/types";
import {
  getAuthContext,
  isAuthSessionMutationApi,
  isProtectedRoute,
  isPublicRoute,
  isSystemAdminRoute,
  isTenantExemptApi,
  isValidUuid,
} from "@/lib/auth/middleware-utils";
import { CSRF_COOKIE, TENANT_COOKIE } from "@/lib/auth/constants";
import {
  applySessionCookiesToResponse,
  clearSessionOnResponse,
  touchSession,
} from "@/lib/auth/session";
import { TENANT_HEADER } from "@/lib/tenant/constants";
import { applyApiCors } from "@/lib/api/cors";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { enforceMiddlewareRateLimit } from "@/lib/rate-limit/enforce";

function applySecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return response;
}

function finalizeApiResponse(
  request: NextRequest,
  response: NextResponse
): NextResponse {
  return applyApiCors(request, applySecurityHeaders(response));
}

async function withRefreshedSession(
  request: NextRequest,
  response: NextResponse,
  session: AuthSession
): Promise<NextResponse> {
  const tokens = await touchSession(session, request.cookies.get(CSRF_COOKIE)?.value);
  if (!tokens) {
    // API clients must receive JSON — never an HTML login redirect (breaks response.json()).
    if (request.nextUrl.pathname.startsWith("/api/")) {
      const unauthorized = NextResponse.json(
        { error: "Session expired. Please sign in again." },
        { status: 401 }
      );
      clearSessionOnResponse(unauthorized);
      return applySecurityHeaders(unauthorized);
    }

    const expired = applySecurityHeaders(
      NextResponse.redirect(new URL("/login", request.url))
    );
    clearSessionOnResponse(expired);
    return expired;
  }

  // Prefer JWT tenant; fall back to selected-company cookie (system admin).
  const tenantToRefresh =
    session.user.tenantId ??
    request.cookies.get(TENANT_COOKIE)?.value ??
    null;
  applySessionCookiesToResponse(response, tokens, tenantToRefresh);
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/") && request.method.toUpperCase() === "OPTIONS") {
    return handleOptionsRequest(request);
  }

  const { session, tenantId } = await getAuthContext(request);

  if (pathname.startsWith("/api/")) {
    const rateLimited = enforceMiddlewareRateLimit(
      request,
      session?.user.id ?? null
    );
    if (rateLimited) {
      return finalizeApiResponse(request, rateLimited);
    }

    if (
      session &&
      isMobileClientRequest(request.headers) &&
      !isMobileAppRole(session.user.role)
    ) {
      return finalizeApiResponse(
        request,
        NextResponse.json({ error: MOBILE_APP_ACCESS_DENIED_MESSAGE }, { status: 403 })
      );
    }

    if (
      isMutationMethod(request.method) &&
      !isCsrfExemptApi(pathname) &&
      !validateCsrfToken(request)
    ) {
      return finalizeApiResponse(
        request,
        NextResponse.json({ error: "Invalid or missing CSRF token." }, { status: 403 })
      );
    }

    if (pathname.startsWith("/api/v1/admin")) {
      if (!session || session.user.role !== "SYSTEM_ADMIN") {
        return finalizeApiResponse(
          request,
          NextResponse.json(
            { error: "System administrator access required." },
            { status: 403 }
          )
        );
      }

      const apiResponse = finalizeApiResponse(request, NextResponse.next());
      apiResponse.headers.set("Cache-Control", "no-store");
      apiResponse.headers.set("x-user-id", session.user.id);
      apiResponse.headers.set("x-user-role", session.user.role);
      return finalizeApiResponse(
        request,
        await withRefreshedSession(request, apiResponse, session)
      );
    }

    const apiResponse = finalizeApiResponse(request, NextResponse.next());
    apiResponse.headers.set("Cache-Control", "no-store");

    if (isTenantExemptApi(pathname)) {
      if (session && !isAuthSessionMutationApi(pathname)) {
        return finalizeApiResponse(
          request,
          await withRefreshedSession(request, apiResponse, session)
        );
      }
      return apiResponse;
    }

    const headerTenantId = request.headers.get(TENANT_HEADER);
    const effectiveTenantId = headerTenantId ?? tenantId;

    if (!effectiveTenantId) {
      if (!session) {
        return finalizeApiResponse(
          request,
          NextResponse.json(
            { error: "Session expired. Please sign in again." },
            { status: 401 }
          )
        );
      }

      return finalizeApiResponse(
        request,
        NextResponse.json(
          {
            error:
              "No company context on this session. Sign out and sign back in, or pick a company if you are a system admin.",
          },
          { status: 400 }
        )
      );
    }

    if (!isValidUuid(effectiveTenantId)) {
      return finalizeApiResponse(
        request,
        NextResponse.json({ error: "Invalid x-tenant-id format" }, { status: 400 })
      );
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set(TENANT_HEADER, effectiveTenantId);

    const proxied = NextResponse.next({ request: { headers: requestHeaders } });
    proxied.headers.set(TENANT_HEADER, effectiveTenantId);

    if (session) {
      return finalizeApiResponse(
        request,
        await withRefreshedSession(request, finalizeApiResponse(request, proxied), session)
      );
    }

    return finalizeApiResponse(request, proxied);
  }

  if (isPublicRoute(pathname)) {
    if (pathname === "/login" && session) {
      if (request.nextUrl.searchParams.get("signedOut") === "1") {
        const cleared = applySecurityHeaders(NextResponse.next());
        clearSessionOnResponse(cleared);
        return cleared;
      }
      return applySecurityHeaders(
        NextResponse.redirect(new URL("/dashboard", request.url))
      );
    }
    return applySecurityHeaders(NextResponse.next());
  }

  if (isProtectedRoute(pathname)) {
    if (!session) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return applySecurityHeaders(NextResponse.redirect(loginUrl));
    }

    if (isSystemAdminRoute(pathname) && session.user.role !== "SYSTEM_ADMIN") {
      return applySecurityHeaders(
        NextResponse.redirect(new URL("/dashboard", request.url))
      );
    }

    if (!canUserAccessRoute(session.user, pathname)) {
      return applySecurityHeaders(
        NextResponse.redirect(new URL("/dashboard", request.url))
      );
    }

    const requestHeaders = new Headers(request.headers);
    if (tenantId && isValidUuid(tenantId)) {
      requestHeaders.set(TENANT_HEADER, tenantId);
    }
    requestHeaders.set("x-user-id", session.user.id);
    requestHeaders.set("x-user-role", session.user.role);

    const pageResponse = applySecurityHeaders(
      NextResponse.next({ request: { headers: requestHeaders } })
    );

    return withRefreshedSession(request, pageResponse, session);
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/api/:path*", "/((?!_next/static|_next/image|favicon.ico|olog-logo.png).*)"],
};
