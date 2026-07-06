import { handleApiError } from "@/lib/api/errors";
import { requireAuditReadAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { listAuditLogs } from "@/lib/audit/query";
import { withPrismaRetry } from "@/lib/prisma";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { auditLogQuerySchema } from "@/lib/validations/audit";

export async function GET(request: Request) {
  try {
    await requireAuditReadAccess();
    const tenantId = await resolveTenantId();

    const { searchParams } = new URL(request.url);
    const query = auditLogQuerySchema.parse({
      userId: searchParams.get("userId") ?? undefined,
      action: searchParams.get("action") ?? undefined,
      startDate: searchParams.get("startDate") ?? undefined,
      endDate: searchParams.get("endDate") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });

    const result = await withPrismaRetry(async () => {
      await ensureTenantExists(tenantId);
      return listAuditLogs(tenantId, query);
    });

    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
