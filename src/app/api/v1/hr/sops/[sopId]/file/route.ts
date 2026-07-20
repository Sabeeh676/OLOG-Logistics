import { handleApiError } from "@/lib/api/errors";
import { requireHrOrOnboardingSelfAccess } from "@/lib/security/api-access";
import { getCompanySop } from "@/lib/hr/sops";
import { readEmployeeDocumentFile } from "@/lib/storage/index";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = {
  params: Promise<{ sopId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireHrOrOnboardingSelfAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { sopId } = await context.params;

    const sop = await getCompanySop(tenantId, sopId);
    const buffer = await readEmployeeDocumentFile(sop.storagePath);

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": sop.mimeType,
        "Content-Disposition": `inline; filename="${sop.fileName}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
