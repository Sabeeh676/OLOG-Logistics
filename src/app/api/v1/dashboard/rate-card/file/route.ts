import { handleApiError } from "@/lib/api/errors";
import { getStationRateCardFile } from "@/lib/dashboard/rate-card";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/ensure-tenant";
import { requireSettingsReadAccess } from "@/lib/security/api-access";

export async function GET(request: Request) {
  try {
    await requireSettingsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const stationCode = new URL(request.url).searchParams.get("station");
    if (!stationCode) {
      return new Response("Station required.", { status: 400 });
    }

    const file = await getStationRateCardFile(tenantId, stationCode);
    if (!file) {
      return new Response("No rate card for this station.", { status: 404 });
    }

    return new Response(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": `inline; filename="${file.fileName}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}