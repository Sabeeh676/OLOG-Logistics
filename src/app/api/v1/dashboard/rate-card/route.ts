import { z } from "zod";
import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { uploadStationRateCardPdf } from "@/lib/dashboard/rate-card";
import { getOpsSettings } from "@/lib/ops-settings/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { requireSettingsWriteAccess } from "@/lib/security/api-access";

const uploadSchema = z.object({
  stationCode: z.string().min(1),
  fileName: z.string().min(1),
  contentBase64: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    await requireSettingsWriteAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const body = uploadSchema.parse(await request.json());
    if (!body.contentBase64.startsWith("data:")) {
      throw new Error("Upload must be a PDF data URL.");
    }
    if (!/pdf/i.test(body.contentBase64) && !/\.pdf$/i.test(body.fileName)) {
      throw new Error("Rate card must be a PDF file.");
    }

    const saved = await uploadStationRateCardPdf(
      tenantId,
      body.stationCode,
      body.contentBase64,
      body.fileName
    );

    const ops = await getOpsSettings(tenantId);
    const station = ops.dashboard.stations[body.stationCode];

    return jsonOk({
      fileName: saved.fileName,
      fileSize: saved.fileSize,
      station,
      downloadUrl: `/api/v1/dashboard/rate-card/file?station=${encodeURIComponent(body.stationCode)}`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}