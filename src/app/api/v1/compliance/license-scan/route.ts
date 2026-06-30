import { ApiError, handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { COMPLIANCE_ADMIN_ROLES } from "@/lib/compliance/auth";
import { scanTenantLicenseCompliance } from "@/lib/compliance/license-scan";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function POST() {
  try {
    await requireApiRoles(COMPLIANCE_ADMIN_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const result = await scanTenantLicenseCompliance(tenantId);

    return jsonOk({
      result,
      message: `Compliance scan complete. ${result.alertsTriggered} notification(s) sent.`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
