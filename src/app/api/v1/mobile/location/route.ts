import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireFieldLocationAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { recordEmployeeLocationPing } from "@/lib/gps/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { recordLocationPingSchema } from "@/lib/validations/gps";

export async function POST(request: Request) {
  try {
    await requireFieldLocationAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const employee = await requireEmployeeForSession(tenantId, session.user);
    const body = recordLocationPingSchema.parse(await request.json());

    const result = await recordEmployeeLocationPing({
      tenantId,
      userId: session.user.id,
      employeeId: employee.id,
      latitude: body.latitude,
      longitude: body.longitude,
      accuracy: body.accuracy,
      heading: body.heading,
      speed: body.speed,
      shiftId: body.shiftId,
      recordedAt: body.recordedAt ? new Date(body.recordedAt) : undefined,
    });

    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
