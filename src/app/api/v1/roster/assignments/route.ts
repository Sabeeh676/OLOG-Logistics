import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { ensureRosterSchema } from "@/lib/db/ensure-roster-schema";
import { upsertRosterAssignment } from "@/lib/roster/service";
import { requireSchedulingManageAccess } from "@/lib/security/api-access";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { upsertRosterAssignmentSchema } from "@/lib/validations/roster";

export async function PATCH(request: Request) {
  try {
    await requireSchedulingManageAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureRosterSchema();

    const body = upsertRosterAssignmentSchema.parse(await request.json());
    const week = await upsertRosterAssignment({
      tenantId,
      weekStart: body.weekStart,
      employeeId: body.employeeId,
      dayOfWeek: body.dayOfWeek,
      blockType: body.blockType,
      note: body.note ?? null,
    });

    return jsonOk(week);
  } catch (error) {
    return handleApiError(error);
  }
}
