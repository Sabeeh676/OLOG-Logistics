import { ApiError, handleApiError } from "@/lib/api/errors";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { decodeCaptureBlob } from "@/lib/amazon-imports/amazon-binary";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

type RouteParams = { params: Promise<{ id: string }> };

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    await requireApiRoles(["COMPANY_ADMIN", "SUPERVISOR"]);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureAmazonImportSchema();

    const { id } = await params;
    const row = await prisma.amazonImportCapture.findFirst({
      where: { id, tenantId },
    });
    if (!row) {
      throw new ApiError(404, "Import capture not found.");
    }

    const blob = decodeCaptureBlob(row.rawText);
    if (!blob) {
      throw new ApiError(404, "This capture has no downloadable file.");
    }

    const fileName =
      (Array.isArray(row.items) &&
        row.items[0] &&
        typeof row.items[0] === "object" &&
        "detail" in row.items[0] &&
        typeof (row.items[0] as { detail?: string }).detail === "string" &&
        (row.items[0] as { detail: string }).detail) ||
      "amazon-import.bin";

    return new Response(new Uint8Array(blob.data), {
      headers: {
        "Content-Type": blob.mime,
        "Content-Disposition": `attachment; filename="${fileName.replace(/"/g, "")}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}