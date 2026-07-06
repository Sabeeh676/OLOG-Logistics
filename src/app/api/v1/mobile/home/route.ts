import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { requireAnyPermission } from "@/lib/security/require-permission";
import { getMobileHomeSummary } from "@/lib/mobile/home-summary";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

/** Mobile home dashboard — shift, attendance, hours, unread summary. */
export async function GET() {
  try {
    await requireAnyPermission([
      "field.schedule",
      "field.timecard",
      "field.inspections",
      "field.marketplace",
      "field.leave",
      "field.onboarding",
      "communications.participate",
      "dispatch.manage",
      "scheduling.manage",
      "tasks.manage",
    ]);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const summary = await getMobileHomeSummary(tenantId, session);
    return jsonOk(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
