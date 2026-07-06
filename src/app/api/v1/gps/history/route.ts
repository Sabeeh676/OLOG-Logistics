import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireLiveGpsReadAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { getEmployeeLocationHistory } from "@/lib/gps/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { locationHistoryQuerySchema } from "@/lib/validations/gps";


export async function GET(request: Request) {
  try {
    await requireLiveGpsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const query = locationHistoryQuerySchema.parse({
      employeeId: searchParams.get("employeeId"),
      date: searchParams.get("date"),
    });

    const history = await getEmployeeLocationHistory({
      tenantId,
      employeeId: query.employeeId,
      date: query.date,
    });

    if (!history) {
      throw new ApiError(404, "Employee not found.");
    }

    return jsonOk(history);
  } catch (error) {
    return handleApiError(error);
  }
}
