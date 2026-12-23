import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { getOpsSettings, updateOpsSettings } from "@/lib/ops-settings/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { requireSettingsReadAccess, requireSettingsWriteAccess } from "@/lib/security/api-access";
import { patchOpsSettingsSchema } from "@/lib/validations/ops-settings";

export async function GET() {
  try {
    await requireSettingsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const settings = await getOpsSettings(tenantId);
    return jsonOk(settings);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireSettingsWriteAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const body = patchOpsSettingsSchema.parse(await request.json());
    const settings = await updateOpsSettings(tenantId, body);
    return jsonOk(settings);
  } catch (error) {
    return handleApiError(error);
  }
}