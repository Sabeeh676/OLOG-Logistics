import { handleApiError } from "@/lib/api/errors";
import { jsonCreated } from "@/lib/api/response";
import { ensureRosterSchema } from "@/lib/db/ensure-roster-schema";
import { copyRosterWeek } from "@/lib/roster/service";
import { requireSchedulingManageAccess } from "@/lib/security/api-access";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { copyRosterWeekSchema } from "@/lib/validations/roster";

export async function POST(request: Request) {
  try {
    await requireSchedulingManageAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureRosterSchema();

    const body = copyRosterWeekSchema.parse(await request.json());
    const result = await copyRosterWeek(
      tenantId,
      body.sourceWeekStart,
      body.targetWeekStart
    );

    return jsonCreated(result);
  } catch (error) {
    return handleApiError(error);
  }
}
