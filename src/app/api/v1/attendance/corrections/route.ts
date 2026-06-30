import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { TIMESHEET_APPROVE_ROLES } from "@/lib/auth/timesheet-auth";
import { listTimecardCorrections } from "@/lib/attendance/corrections";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { listTimecardCorrectionsQuerySchema } from "@/lib/validations/attendance-corrections";

export async function GET(request: Request) {
  try {
    await requireApiRoles(TIMESHEET_APPROVE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const query = listTimecardCorrectionsQuerySchema.parse({
      status: searchParams.get("status") ?? undefined,
    });

    const corrections = await listTimecardCorrections(tenantId, {
      status: query.status,
    });

    return jsonOk({ corrections });
  } catch (error) {
    return handleApiError(error);
  }
}
