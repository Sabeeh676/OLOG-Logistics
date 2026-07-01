import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { TASK_MANAGE_ROLES } from "@/lib/tasks/auth";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { listTeamWorkItems } from "@/lib/work-items/service";

export async function GET() {
  try {
    await requireApiRoles(TASK_MANAGE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const items = await listTeamWorkItems(tenantId);
    return jsonOk({ items });
  } catch (error) {
    return handleApiError(error);
  }
}
