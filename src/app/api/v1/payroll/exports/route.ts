import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { listPayrollExportLogs } from "@/lib/payroll/integration";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { requirePermission } from "@/lib/security/require-permission";

export async function GET(request: Request) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("payroll.export", user);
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
