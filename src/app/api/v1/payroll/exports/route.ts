import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { PAYROLL_EXPORT_ROLES } from "@/lib/payroll/auth";
import { listPayrollExportLogs } from "@/lib/payroll/integration";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function GET(request: Request) {
  try {
    await requireApiRoles(PAYROLL_EXPORT_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const limit = Number(searchParams.get("limit") ?? "20");

    const logs = await listPayrollExportLogs(tenantId, Math.min(limit, 50));
    return jsonOk(logs);
  } catch (error) {
    return handleApiError(error);
  }
}
