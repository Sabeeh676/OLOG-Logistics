import { handleApiError } from "@/lib/api/errors";
import { requireTimesheetApproveAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { listTimecardCorrections } from "@/lib/attendance/corrections";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { listTimecardCorrectionsQuerySchema } from "@/lib/validations/attendance-corrections";

export async function GET(request: Request) {
  try {
    await requireTimesheetApproveAccess();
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
