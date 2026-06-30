import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { HR_WRITE_ROLES } from "@/lib/hr/auth";
import { deleteEmployeeDocument } from "@/lib/hr/documents";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = {
  params: Promise<{ documentId: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireApiRoles(HR_WRITE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { documentId } = await context.params;

    await deleteEmployeeDocument(tenantId, documentId);
    return jsonOk({ message: "Document deleted." });
  } catch (error) {
    return handleApiError(error);
  }
}
