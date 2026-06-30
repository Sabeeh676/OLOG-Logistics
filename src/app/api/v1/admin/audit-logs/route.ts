import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { listGlobalAuditLogs } from "@/lib/audit/query";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { auditLogQuerySchema } from "@/lib/validations/audit";

export async function GET(request: Request) {
  try {
    await requireApiRoles(["SYSTEM_ADMIN"]);

    const { searchParams } = new URL(request.url);
    const query = auditLogQuerySchema.parse({
      userId: searchParams.get("userId") ?? undefined,
      action: searchParams.get("action") ?? undefined,
      startDate: searchParams.get("startDate") ?? undefined,
      endDate: searchParams.get("endDate") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });

    const tenantId = searchParams.get("tenantId") ?? undefined;

    const result = await listGlobalAuditLogs({
      ...query,
      tenantId: tenantId || undefined,
    });

    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
