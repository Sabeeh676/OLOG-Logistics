import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { TIMESHEET_READ_ROLES } from "@/lib/auth/timesheet-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { getEmployeeTimesheetActivity } from "@/lib/timesheets/mobile-activity";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { handleOptionsRequest } from "@/lib/api/handle-options";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

/** Mobile §16 — today's timecard, recent timesheets, and punch history. */
export async function GET(request: Request) {
  try {
    await requireApiRoles(TIMESHEET_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const activity = await getEmployeeTimesheetActivity(tenantId, employee.id);

    return jsonOk(activity);
  } catch (error) {
    return handleApiError(error);
  }
}
