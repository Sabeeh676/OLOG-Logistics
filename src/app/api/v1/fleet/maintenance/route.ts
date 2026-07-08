import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import {
  getFleetReviewQueue,
  listFleetMaintenanceSummaries,
} from "@/lib/fleet/maintenance-service";
import { countActionableMaintenanceItems } from "@/lib/fleet/maintenance";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { requireAnyPermission } from "@/lib/security/require-permission";

export async function GET() {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requireAnyPermission(["vehicles.view", "vehicles.manage"], user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const summaries = await listFleetMaintenanceSummaries(tenantId);
    const reviewQueue = await getFleetReviewQueue(tenantId);

    return jsonOk({
      summaries,
      actionableMaintenanceCount: countActionableMaintenanceItems(summaries),
      needsIntakeCount: summaries.filter((summary) => summary.needsIntake).length,
      needsProfileCount: summaries.filter((summary) => summary.needsProfile).length,
      reviewQueue,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
