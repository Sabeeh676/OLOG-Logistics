import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { TIMESHEET_READ_ROLES } from "@/lib/auth/timesheet-auth";
import { listTeamTimesheets } from "@/lib/timesheets/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { listTimesheetsQuerySchema } from "@/lib/validations/timesheets";

export async function GET(request: Request) {
  try {
    await requireApiRoles(TIMESHEET_READ_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const query = listTimesheetsQuerySchema.parse({
      status: searchParams.get("status") ?? undefined,
    });

    const timesheets = await listTeamTimesheets(tenantId, {
      status: query.status,
    });

    return jsonOk({ timesheets });
  } catch (error) {
    return handleApiError(error);
  }
}
