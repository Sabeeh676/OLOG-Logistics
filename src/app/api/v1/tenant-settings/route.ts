import { handleApiError } from "@/lib/api/errors";
import { requireSettingsReadAccess, requireSettingsWriteAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import {
  getTenantSettings,
  updateTenantSettings,
} from "@/lib/tenant-settings/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateTenantSettingsSchema } from "@/lib/validations/tenant-settings";

export async function GET() {
  try {
    await requireSettingsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const settings = await getTenantSettings(tenantId);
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

    const body = updateTenantSettingsSchema.parse(await request.json());
    const settings = await updateTenantSettings(tenantId, body);

    return jsonOk(settings);
  } catch (error) {
    return handleApiError(error);
  }
}
