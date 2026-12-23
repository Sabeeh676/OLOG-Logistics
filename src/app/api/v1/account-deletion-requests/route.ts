import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { listPendingAccountDeletionRequests } from "@/lib/account-deletion/service";
import { requireSettingsReadAccess } from "@/lib/security/api-access";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

/** Lists pending mobile account deletion requests for settings review. */
export async function GET() {
  try {
    await requireSettingsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const requests = await listPendingAccountDeletionRequests(tenantId);
    return jsonOk(requests);
  } catch (error) {
    return handleApiError(error);
  }
}