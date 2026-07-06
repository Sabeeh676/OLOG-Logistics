import { ApiError, handleApiError } from "@/lib/api/errors";
import { requireComplianceAdminAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { scanTenantLicenseCompliance } from "@/lib/compliance/license-scan";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function POST() {
  try {
    await requireComplianceAdminAccess();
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
