import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { HR_READ_ROLES, HR_WRITE_ROLES, ONBOARDING_SELF_ROLES } from "@/lib/hr/auth";
import {
  createEmployeeDocument,
  listEmployeeDocuments,
} from "@/lib/hr/documents";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { saveEmployeeDocumentFile } from "@/lib/storage/index";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { createEmployeeDocumentSchema } from "@/lib/validations/hr";

type RouteContext = {
  params: Promise<{ employeeId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireApiRoles([...HR_READ_ROLES, ...ONBOARDING_SELF_ROLES]);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { employeeId } = await context.params;

    const isManager = HR_READ_ROLES.includes(session.user.role);
    if (!isManager) {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      if (employee.id !== employeeId) {
        return handleApiError(new Error("You can only view your own documents."));
      }
    }

    const documents = await listEmployeeDocuments(tenantId, employeeId);
    return jsonOk(documents);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    await requireApiRoles([...HR_WRITE_ROLES, ...ONBOARDING_SELF_ROLES]);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { employeeId } = await context.params;

    const isManager = HR_WRITE_ROLES.includes(session.user.role);
    if (!isManager) {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      if (employee.id !== employeeId) {
        return handleApiError(new Error("You can only upload to your own vault."));
      }
    }

    const body = createEmployeeDocumentSchema.parse(await request.json());
    const saved = await saveEmployeeDocumentFile(
      tenantId,
      employeeId,
      body.contentBase64,
      body.fileName
    );

    const document = await createEmployeeDocument(
      tenantId,
      employeeId,
      session.user.id,
      {
        title: body.title,
        category: body.category,
        fileName: saved.fileName,
        mimeType: saved.mimeType,
        fileSize: saved.fileSize,
        storagePath: saved.storagePath,
        notes: body.notes,
        expiresAt: body.expiresAt,
        onboardingItemId: body.onboardingItemId,
        uploadedByManager: isManager,
      }
    );

    return jsonCreated(document);
  } catch (error) {
    return handleApiError(error);
  }
}
