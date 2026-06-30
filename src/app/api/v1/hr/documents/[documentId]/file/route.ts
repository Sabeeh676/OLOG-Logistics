import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { HR_READ_ROLES, ONBOARDING_SELF_ROLES } from "@/lib/hr/auth";
import { getEmployeeDocument } from "@/lib/hr/documents";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { readEmployeeDocumentFile } from "@/lib/storage/index";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = {
  params: Promise<{ documentId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireApiRoles([...HR_READ_ROLES, ...ONBOARDING_SELF_ROLES]);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { documentId } = await context.params;

    const document = await getEmployeeDocument(tenantId, documentId);
    const isManager = HR_READ_ROLES.includes(session.user.role);

    if (!isManager) {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      if (document.employeeId !== employee.id) {
        throw new ApiError(403, "You can only download your own documents.");
      }
    }

    const buffer = await readEmployeeDocumentFile(document.storagePath);

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": document.mimeType,
        "Content-Disposition": `inline; filename="${document.fileName}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
