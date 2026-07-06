import { handleApiError } from "@/lib/api/errors";
import { requireHrReadAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { listTeamOnboardingSummaries } from "@/lib/hr/onboarding";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function GET() {
  try {
    await requireHrReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const summaries = await listTeamOnboardingSummaries(tenantId);
    return jsonOk(summaries);
  } catch (error) {
    return handleApiError(error);
  }
}
