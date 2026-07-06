import { handleApiError } from "@/lib/api/errors";
import { requireTimesheetReadAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { listTeamTimesheets } from "@/lib/timesheets/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { listTimesheetsQuerySchema } from "@/lib/validations/timesheets";

export async function GET(request: Request) {
  try {
    await requireTimesheetReadAccess();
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
