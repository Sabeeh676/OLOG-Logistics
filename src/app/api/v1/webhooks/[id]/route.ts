import { handleApiError } from "@/lib/api/errors";
import { requireWebhooksManageAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import {
  deleteWebhookEndpoint,
  updateWebhookEndpoint,
} from "@/lib/webhooks/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateWebhookEndpointSchema } from "@/lib/validations/webhooks";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireWebhooksManageAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;
    const body = updateWebhookEndpointSchema.parse(await request.json());

    const endpoint = await updateWebhookEndpoint(tenantId, id, body);
    return jsonOk(endpoint);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireWebhooksManageAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    await deleteWebhookEndpoint(tenantId, id);
    return jsonOk({ message: "Webhook endpoint removed." });
  } catch (error) {
    return handleApiError(error);
  }
}
