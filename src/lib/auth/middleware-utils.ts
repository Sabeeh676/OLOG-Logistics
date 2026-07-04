import type { NextRequest } from "next/server";
import {
  AUTH_SESSION_MUTATION_API_PREFIXES,
  PROTECTED_ROUTE_PREFIXES,
  PUBLIC_ROUTES,
  SYSTEM_ADMIN_ROUTE_PREFIXES,
  TENANT_EXEMPT_API_PREFIXES,
  TENANT_COOKIE,
} from "@/lib/auth/constants";
import { TENANT_HEADER } from "@/lib/tenant/constants";
import {
  getSessionFromRequest,
  resolveEffectiveTenantId,
} from "@/lib/auth/session";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

export function isProtectedRoute(pathname: string): boolean {
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function isTenantExemptApi(pathname: string): boolean {
  return TENANT_EXEMPT_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/** Login/logout/activate — middleware must not refresh an existing session on these. */
export function isAuthSessionMutationApi(pathname: string): boolean {
  return AUTH_SESSION_MUTATION_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function isSystemAdminRoute(pathname: string): boolean {
  return SYSTEM_ADMIN_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export async function getAuthContext(request: NextRequest) {
  const session = await getSessionFromRequest(request);
  const headerTenantId = request.headers.get(TENANT_HEADER);
  const cookieTenantId = request.cookies.get(TENANT_COOKIE)?.value ?? null;

  const tenantId = resolveEffectiveTenantId(
    session,
    headerTenantId,
    cookieTenantId
  );

  return { session, tenantId };
}
