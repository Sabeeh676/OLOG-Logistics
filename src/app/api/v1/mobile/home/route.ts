import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { SHIFT_SELF_READ_ROLES } from "@/lib/auth/shift-auth";
import { getMobileHomeSummary } from "@/lib/mobile/home-summary";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

/** Mobile home dashboard — shift, attendance, hours, unread summary. */
export async function GET() {
  try {
    await requireApiRoles(SHIFT_SELF_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const summary = await getMobileHomeSummary(tenantId, session);
    return jsonOk(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
