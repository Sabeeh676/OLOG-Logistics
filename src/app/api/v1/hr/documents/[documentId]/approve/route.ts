import { handleApiError } from "@/lib/api/errors";
import { requireHrReadAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonOk } from "@/lib/api/response";
import { approveEmployeeDocument } from "@/lib/hr/documents";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = {
  params: Promise<{ documentId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  try {
    await requireHrReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { documentId } = await context.params;

    const document = await approveEmployeeDocument(
      tenantId,
      documentId,
      session.user.id
    );

    return jsonOk({ document });
  } catch (error) {
    return handleApiError(error);
  }
}
