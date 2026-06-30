import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { assertCronAuthorized } from "@/lib/cron/authorize";
import { scanAllTenantsDocumentExpiry } from "@/lib/hr/document-expiry-scan";

export async function GET(request: Request) {
  try {
    assertCronAuthorized(request);

    const result = await scanAllTenantsDocumentExpiry();

    return jsonOk({
      ...result,
      message: `Document expiry scan complete across ${result.tenantsScanned} tenant(s).`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  return GET(request);
}
