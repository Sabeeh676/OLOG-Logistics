import { z } from "zod";
import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { uploadCoachingVideo } from "@/lib/coaching-videos/storage";
import { getOpsSettings } from "@/lib/ops-settings/service";
import { requireSettingsWriteAccess } from "@/lib/security/api-access";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

const bodySchema = z.object({
  slotId: z.string().min(1),
  locale: z.enum(["en", "es"]),
  fileName: z.string().min(1),
  contentBase64: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    await requireSettingsWriteAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const body = bodySchema.parse(await request.json());
    if (!body.contentBase64.startsWith("data:")) {
      throw new Error("Upload must be a data URL.");
    }

    const saved = await uploadCoachingVideo(
      tenantId,
      body.slotId,
      body.locale,
      body.contentBase64,
      body.fileName
    );

    const ops = await getOpsSettings(tenantId);
    const slot = ops.performanceCoaching.coachingVideos.slots.find(
      (row) => row.id === body.slotId
    );

    return jsonOk({
      fileName: saved.fileName,
      fileSize: saved.fileSize,
      slot,
      downloadUrl: `/api/v1/performance/coaching-videos/file?slot=${encodeURIComponent(body.slotId)}&locale=${body.locale}`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}