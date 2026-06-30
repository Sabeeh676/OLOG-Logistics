import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { WEBHOOK_MANAGE_ROLES } from "@/lib/webhooks/auth";
import { listWebhookDeliveries } from "@/lib/webhooks/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function GET(request: Request) {
  try {
    await requireApiRoles(WEBHOOK_MANAGE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const endpointId = searchParams.get("endpointId") ?? undefined;
    const limit = searchParams.get("limit")
      ? Number(searchParams.get("limit"))
      : undefined;

    const deliveries = await listWebhookDeliveries(tenantId, {
      endpointId,
      limit: Number.isFinite(limit) ? limit : undefined,
    });

    return jsonOk(deliveries);
  } catch (error) {
    return handleApiError(error);
  }
}
