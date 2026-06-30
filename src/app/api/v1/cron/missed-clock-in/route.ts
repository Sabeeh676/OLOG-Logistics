import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { assertCronAuthorized } from "@/lib/cron/authorize";
import { scanAllTenantsMissedClockIns } from "@/lib/attendance/missed-clock-in-scan";

export async function GET(request: Request) {
  try {
    assertCronAuthorized(request);

    const result = await scanAllTenantsMissedClockIns();

    return jsonOk({
      ...result,
      message: `Missed clock-in scan complete across ${result.tenantsScanned} tenant(s).`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  return GET(request);
}
