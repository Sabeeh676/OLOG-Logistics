import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonOk } from "@/lib/api/response";
import { deleteCompanySop } from "@/lib/hr/sops";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = {
  params: Promise<{ sopId: string }>;
};

function canManageSops(role: string): boolean {
  return (
    role === "SYSTEM_ADMIN" ||
    role === "COMPANY_ADMIN" ||
    role === "SUPERVISOR"
  );
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();

    if (!canManageSops(session.user.role)) {
      throw new ApiError(403, "Only admins and supervisors can remove SOPs.");
    }

    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { sopId } = await context.params;

    await deleteCompanySop(tenantId, sopId);
    return jsonOk({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
