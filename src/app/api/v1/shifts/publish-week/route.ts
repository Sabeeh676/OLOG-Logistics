import { z } from "zod";
import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { SHIFT_WRITE_ROLES } from "@/lib/auth/shift-auth";
import { publishWeekShifts } from "@/lib/shifts/publish";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

const publishWeekSchema = z.object({
  weekStart: z.string().min(1),
  employeeIds: z.array(z.string().uuid()).optional(),
});

export async function POST(request: Request) {
  try {
    await requireApiRoles(SHIFT_WRITE_ROLES);
    const session = await requireApiSession();
    const auditMeta = getRequestAuditMeta(request);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const body = publishWeekSchema.parse(await request.json());
    const result = await publishWeekShifts(
      tenantId,
      body.weekStart,
      session.user.id,
      body.employeeIds ? { employeeIds: body.employeeIds } : undefined
    );

    recordAuditLog({
      tenantId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.SCHEDULE_PUBLISHED,
      entityType: AUDIT_ENTITY_TYPES.SHIFT,
      entityId: tenantId,
      ipAndDevice: auditMeta.ipAndDevice,
      afterData: {
        weekStart: result.weekStart,
        weekEnd: result.weekEnd,
        published: result.published,
        employeeCount: result.employeeCount,
        targetedEmployeeIds: result.targetedEmployeeIds,
      },
    });

    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
