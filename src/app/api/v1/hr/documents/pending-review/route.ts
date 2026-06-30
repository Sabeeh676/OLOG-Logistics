import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { HR_READ_ROLES } from "@/lib/hr/auth";
import { listHrReviewQueue } from "@/lib/hr/reconcile-document-reviews";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function GET() {
  try {
    await requireApiRoles(HR_READ_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const queue = await listHrReviewQueue(tenantId);
    return jsonOk(queue);
  } catch (error) {
    return handleApiError(error);
  }
}
