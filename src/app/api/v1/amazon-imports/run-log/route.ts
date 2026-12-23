import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { loadAmazonRunLog } from "@/lib/ops-settings/run-log";
import { getOpsSettings } from "@/lib/ops-settings/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { requireSettingsReadAccess } from "@/lib/security/api-access";

export async function GET(request: Request) {
  try {
    await requireSettingsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const url = new URL(request.url);
    const limit = Math.min(Number(url.searchParams.get("limit") ?? "40"), 100);

    const ops = await getOpsSettings(tenantId);
    const station = ops.stations[0]?.code;
    const dsp = ops.amazon.dspCode || undefined;

    const rows = await loadAmazonRunLog(tenantId, {
      limit,
      stationCode: station,
      dspCode: dsp,
    });

    return jsonOk({ rows });
  } catch (error) {
    return handleApiError(error);
  }
}