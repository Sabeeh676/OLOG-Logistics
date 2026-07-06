import { handleApiError } from "@/lib/api/errors";
import { requireHrReadAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { listHrReviewQueue } from "@/lib/hr/reconcile-document-reviews";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function GET() {
  try {
    await requireHrReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const queue = await listHrReviewQueue(tenantId);
    return jsonOk(queue);
  } catch (error) {
    return handleApiError(error);
  }
}
