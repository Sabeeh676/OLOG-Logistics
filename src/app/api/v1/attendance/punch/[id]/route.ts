import { handleApiError } from "@/lib/api/errors";
import { requireAttendanceReadAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonOk } from "@/lib/api/response";
import { getTimePunchById } from "@/lib/attendance/service";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = { params: Promise<{ id: string }> };

/** GET — single time punch record for the logged-in employee. */
export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireAttendanceReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const { id } = await context.params;

    const punch = await getTimePunchById(tenantId, id, employee.id);

    return jsonOk(punch);
  } catch (error) {
    return handleApiError(error);
  }
}
