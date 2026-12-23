import { z } from "zod";
import { handleApiError } from "@/lib/api/errors";
import { getCoachingVideoFile } from "@/lib/coaching-videos/storage";
import { requireSettingsReadAccess } from "@/lib/security/api-access";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function GET(request: Request) {
  try {
    await requireSettingsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const params = Object.fromEntries(new URL(request.url).searchParams);
    const query = z
      .object({
        slot: z.string().min(1),
        locale: z.enum(["en", "es"]),
      })
      .parse(params);

    const file = await getCoachingVideoFile(tenantId, query.slot, query.locale);
    if (!file) {
      return new Response("No video for this slot.", { status: 404 });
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