import { handleApiError } from "@/lib/api/errors";
import { requireWebhooksManageAccess } from "@/lib/security/api-access";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import {
  createWebhookEndpoint,
  listWebhookEndpoints,
} from "@/lib/webhooks/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { createWebhookEndpointSchema } from "@/lib/validations/webhooks";

export async function GET() {
  try {
    await requireWebhooksManageAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const endpoints = await listWebhookEndpoints(tenantId);
    return jsonOk(endpoints);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireWebhooksManageAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const body = createWebhookEndpointSchema.parse(await request.json());
    const result = await createWebhookEndpoint(tenantId, body);

    return jsonCreated({
      endpoint: result.endpoint,
      secret: result.secret,
      message:
        "Webhook endpoint created. Copy the signing secret now — it will not be shown again.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
