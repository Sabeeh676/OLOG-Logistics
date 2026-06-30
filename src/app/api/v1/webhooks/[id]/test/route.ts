import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { WEBHOOK_MANAGE_ROLES } from "@/lib/webhooks/auth";
import { sendTestWebhook } from "@/lib/webhooks/dispatch";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    await requireApiRoles(WEBHOOK_MANAGE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const result = await sendTestWebhook(tenantId, id);

    return jsonOk({
      ...result,
      message: result.success
        ? "Test webhook delivered successfully."
        : result.errorMessage ?? "Test webhook delivery failed.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
