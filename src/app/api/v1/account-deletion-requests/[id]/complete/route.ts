import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { completeAccountDeletionRequest } from "@/lib/account-deletion/service";
import { requireSettingsWriteAccess } from "@/lib/security/api-access";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = { params: Promise<{ id: string }> };

/** Completes a deletion request — disables login; keeps operational history. */
export async function POST(_request: Request, context: RouteContext) {
  try {
    await requireSettingsWriteAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const result = await completeAccountDeletionRequest(tenantId, id, session.user.id);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}