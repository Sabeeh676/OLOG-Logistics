import { headers } from "next/headers";
import { ApiError } from "@/lib/api/errors";
import { TENANT_HEADER } from "@/lib/tenant/constants";

export { TENANT_HEADER, withTenant } from "@/lib/tenant/constants";

/** Resolves tenant UUID from request headers for multi-tenant API isolation. */
export async function resolveTenantId(): Promise<string> {
  const headerStore = await headers();
  const tenantId = headerStore.get(TENANT_HEADER);

  if (!tenantId) {
    throw new ApiError(400, "Missing x-tenant-id header");
  }

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuidRegex.test(tenantId)) {
    throw new ApiError(400, "Invalid x-tenant-id format");
  }

  return tenantId;
}
