import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { TIMESHEET_READ_ROLES } from "@/lib/auth/timesheet-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { getOrGenerateEmployeeTimesheet } from "@/lib/timesheets/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function GET(request: Request) {
  try {
    await requireApiRoles(TIMESHEET_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const { searchParams } = new URL(request.url);

    const timesheet = await getOrGenerateEmployeeTimesheet(
      tenantId,
      employee.id,
      {
        periodStart: searchParams.get("periodStart") ?? undefined,
      }
    );

    return jsonOk({ timesheet });
  } catch (error) {
    return handleApiError(error);
  }
}
