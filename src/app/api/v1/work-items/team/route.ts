import { handleApiError } from "@/lib/api/errors";
import { requireTasksManageAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { listTeamWorkItems } from "@/lib/work-items/service";

export async function GET() {
  try {
    await requireTasksManageAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const items = await listTeamWorkItems(tenantId);
    return jsonOk({ items });
  } catch (error) {
    return handleApiError(error);
  }
}
