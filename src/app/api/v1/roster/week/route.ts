import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { ensureRosterSchema } from "@/lib/db/ensure-roster-schema";
import { getOrCreateRosterWeek } from "@/lib/roster/service";
import {
  requireSchedulingManageAccess,
  requireSchedulingReadAccess,
} from "@/lib/security/api-access";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { rosterWeekQuerySchema } from "@/lib/validations/roster";

export async function GET(request: Request) {
  try {
    const user = await requireSchedulingReadAccess();
    await ensureTenantExists(user.tenantId!);
    await ensureRosterSchema();

    const tenantId = await resolveTenantId();
    const { searchParams } = new URL(request.url);
    const { weekStart } = rosterWeekQuerySchema.parse({
      weekStart: searchParams.get("weekStart"),
    });

    let canManage = false;
    try {
      await requireSchedulingManageAccess(user);
      canManage = true;
    } catch {
      canManage = false;
    }

    const week = await getOrCreateRosterWeek(tenantId, weekStart, canManage);
    return jsonOk(week);
  } catch (error) {
    return handleApiError(error);
  }
}
