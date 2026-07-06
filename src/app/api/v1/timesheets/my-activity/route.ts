import { handleApiError } from "@/lib/api/errors";
import { requireTimesheetReadAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonOk } from "@/lib/api/response";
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
    await requireTimesheetReadAccess();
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
