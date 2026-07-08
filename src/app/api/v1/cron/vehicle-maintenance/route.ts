import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { assertCronAuthorized } from "@/lib/cron/authorize";
import { scanAllTenantsVehicleMaintenance } from "@/lib/fleet/maintenance-scan";

export async function GET(request: Request) {
  try {
    assertCronAuthorized(request);

    const result = await scanAllTenantsVehicleMaintenance();

    return jsonOk({
      ...result,
      message: `Vehicle maintenance scan complete across ${result.tenantsScanned} tenant(s).`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  return GET(request);
}
