import { handleApiError } from "@/lib/api/errors";
import { requireLiveGpsReadAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { getLiveDriverLocations } from "@/lib/gps/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";


export async function GET() {
  try {
    await requireLiveGpsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const drivers = await getLiveDriverLocations(tenantId);
    return jsonOk({
      drivers,
      refreshedAt: new Date().toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
