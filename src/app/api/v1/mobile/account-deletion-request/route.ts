import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requestMobileAccountDeletion } from "@/lib/account-deletion/service";
import { requireApiSession } from "@/lib/auth/api-auth";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

/** Mobile user queues an account deletion request for owner review. */
export async function POST() {
  try {
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const request = await requestMobileAccountDeletion(tenantId, session.user.id);
    return jsonOk(request);
  } catch (error) {
    return handleApiError(error);
  }
}