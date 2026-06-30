import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { getLiveDriverLocations } from "@/lib/gps/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

const LIVE_GPS_READ_ROLES = ["COMPANY_ADMIN", "SUPERVISOR"] as const;

export async function GET() {
  try {
    await requireApiRoles([...LIVE_GPS_READ_ROLES]);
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
