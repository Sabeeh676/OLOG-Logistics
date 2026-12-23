import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { getOpsSettings } from "@/lib/ops-settings/service";
import { buildPluginConfig } from "@/lib/plugin/config";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

/** Plugin read model: stations, DSP, daily sync job toggles. */
export async function GET() {
  try {
    await requireApiRoles(["COMPANY_ADMIN", "SUPERVISOR"]);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const ops = await getOpsSettings(tenantId);
    return jsonOk(buildPluginConfig(ops));
  } catch (error) {
    return handleApiError(error);
  }
}