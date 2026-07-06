import { handleApiError } from "@/lib/api/errors";
import { requireSchedulingManageAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { deleteAvailability } from "@/lib/availability/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireSchedulingManageAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    await deleteAvailability(tenantId, id);
    return jsonOk({ message: "Availability removed." });
  } catch (error) {
    return handleApiError(error);
  }
}
