import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { requireApiSession } from "@/lib/auth/api-auth";
import { ensureRosterSchema } from "@/lib/db/ensure-roster-schema";
import { publishRosterWeek } from "@/lib/roster/service";
import { requireSchedulingManageAccess } from "@/lib/security/api-access";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { publishRosterWeekSchema } from "@/lib/validations/roster";

export async function POST(request: Request) {
  try {
    await requireSchedulingManageAccess();
    const session = await requireApiSession();
    const auditMeta = getRequestAuditMeta(request);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureRosterSchema();

    const body = publishRosterWeekSchema.parse(await request.json());
    const result = await publishRosterWeek(tenantId, body.weekStart, session.user.id);

    recordAuditLog({
      tenantId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.SCHEDULE_PUBLISHED,
      entityType: AUDIT_ENTITY_TYPES.SHIFT,
      entityId: result.week.id,
      ipAndDevice: auditMeta.ipAndDevice,
      afterData: {
        kind: "roster_week",
        weekStart: result.week.weekStart,
        assignmentCount: result.week.assignments.length,
        notifiedEmployees: result.notifiedEmployees,
      },
    });

    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
