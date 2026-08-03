import { cookies, headers } from "next/headers";
import { ApiError } from "@/lib/api/errors";
import { TENANT_COOKIE } from "@/lib/auth/constants";
import { getSessionFromCookies, resolveEffectiveTenantId } from "@/lib/auth/session";
import { TENANT_HEADER } from "@/lib/tenant/constants";

export { TENANT_HEADER, withTenant } from "@/lib/tenant/constants";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Resolves tenant UUID from request headers for multi-tenant API isolation. */
export async function resolveTenantId(): Promise<string> {
  const headerStore = await headers();
  const headerTenantId = headerStore.get(TENANT_HEADER);

  // Middleware normally injects x-tenant-id. Fall back to session/cookie if
  // that header is missing (e.g. platform quirks or stale client cookies).
  let tenantId = headerTenantId;
  if (!tenantId) {
    const cookieStore = await cookies();
    const cookieTenantId = cookieStore.get(TENANT_COOKIE)?.value ?? null;
    const session = await getSessionFromCookies();
    tenantId = resolveEffectiveTenantId(session, null, cookieTenantId);
  }

  if (!tenantId) {
    throw new ApiError(400, "Missing x-tenant-id header or tenant session");
  }

  if (!UUID_REGEX.test(tenantId)) {
    throw new ApiError(400, "Invalid x-tenant-id format");
  }

  return tenantId;
}
