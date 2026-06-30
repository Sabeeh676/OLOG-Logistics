import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import {
  TENANT_SETTINGS_READ_ROLES,
  TENANT_SETTINGS_WRITE_ROLES,
} from "@/lib/auth/settings-auth";
import {
  getTenantSettings,
  updateTenantSettings,
} from "@/lib/tenant-settings/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateTenantSettingsSchema } from "@/lib/validations/tenant-settings";

export async function GET() {
  try {
    await requireApiRoles(TENANT_SETTINGS_READ_ROLES);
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
    await requireApiRoles(TENANT_SETTINGS_WRITE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const body = updateTenantSettingsSchema.parse(await request.json());
    const settings = await updateTenantSettings(tenantId, body);

    return jsonOk(settings);
  } catch (error) {
    return handleApiError(error);
  }
}
