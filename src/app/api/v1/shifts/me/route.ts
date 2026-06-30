import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { SHIFT_SELF_READ_ROLES } from "@/lib/auth/shift-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { listDriverAssignedShifts } from "@/lib/shifts/driver-shifts";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

/** Returns shifts assigned to the logged-in employee only. */
export async function GET() {
  try {
    await requireApiRoles(SHIFT_SELF_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const shifts = await listDriverAssignedShifts(tenantId, employee.id);

    return jsonOk(shifts);
  } catch (error) {
    return handleApiError(error);
  }
}
