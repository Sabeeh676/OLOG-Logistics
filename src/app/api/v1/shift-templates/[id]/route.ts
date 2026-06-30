import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { SHIFT_WRITE_ROLES } from "@/lib/auth/shift-auth";
import { deleteShiftTemplate } from "@/lib/shift-templates/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireApiRoles(SHIFT_WRITE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    await deleteShiftTemplate(tenantId, id);
    return jsonOk({ message: "Shift template removed." });
  } catch (error) {
    return handleApiError(error);
  }
}
