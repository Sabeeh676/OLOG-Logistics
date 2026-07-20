import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireHrOrOnboardingSelfAccess } from "@/lib/security/api-access";
import { createCompanySop, listCompanySops } from "@/lib/hr/sops";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { createCompanySopSchema } from "@/lib/validations/hr";

function canUploadSops(role: string): boolean {
  return (
    role === "SYSTEM_ADMIN" ||
    role === "COMPANY_ADMIN" ||
    role === "SUPERVISOR"
  );
}

export async function GET() {
  try {
    await requireHrOrOnboardingSelfAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const sops = await listCompanySops(tenantId);
    return jsonOk(sops);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireApiSession();

    if (!canUploadSops(session.user.role)) {
      throw new ApiError(403, "Only admins and supervisors can upload SOPs.");
    }

    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const body = createCompanySopSchema.parse(await request.json());

    const sop = await createCompanySop({
      tenantId,
      uploadedByUserId: session.user.id,
      title: body.title,
      description: body.description,
      fileName: body.fileName,
      contentBase64: body.contentBase64,
    });

    return jsonCreated(sop);
  } catch (error) {
    return handleApiError(error);
  }
}
