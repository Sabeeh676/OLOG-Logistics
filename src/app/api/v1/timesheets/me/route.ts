import { handleApiError } from "@/lib/api/errors";
import { requireTimesheetReadAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonOk } from "@/lib/api/response";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { getOrGenerateEmployeeTimesheet } from "@/lib/timesheets/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function GET(request: Request) {
  try {
    await requireTimesheetReadAccess();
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
