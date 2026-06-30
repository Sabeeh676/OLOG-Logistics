import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { HR_READ_ROLES } from "@/lib/hr/auth";
import { rejectEmployeeDocument } from "@/lib/hr/documents";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { rejectDocumentSchema } from "@/lib/validations/hr";

type RouteContext = {
  params: Promise<{ documentId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(HR_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { documentId } = await context.params;

    const body = rejectDocumentSchema.parse(await request.json());
    const document = await rejectEmployeeDocument(
      tenantId,
      documentId,
      session.user.id,
      body.note
    );

    return jsonOk({ document });
  } catch (error) {
    return handleApiError(error);
  }
}
