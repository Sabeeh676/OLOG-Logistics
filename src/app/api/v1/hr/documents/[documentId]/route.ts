import { handleApiError } from "@/lib/api/errors";
import { requireHrWriteAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { deleteEmployeeDocument } from "@/lib/hr/documents";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = {
  params: Promise<{ documentId: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireHrWriteAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { documentId } = await context.params;

    await deleteEmployeeDocument(tenantId, documentId);
    return jsonOk({ message: "Document deleted." });
  } catch (error) {
    return handleApiError(error);
  }
}
