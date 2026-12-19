import { ApiError, handleApiError } from "@/lib/api/errors";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { jsonCreated } from "@/lib/api/response";
import { importPerformanceWeekFile } from "@/lib/amazon-imports/service";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { resolveTenantId } from "@/lib/tenant/context";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

const MAX_BYTES = 8 * 1024 * 1024;

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

export async function POST(request: Request) {
  try {
    const session = await requireApiRoles(["COMPANY_ADMIN", "SUPERVISOR"]);
    const user = await enrichSessionUser(session.user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureAmazonImportSchema();

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      throw new ApiError(400, "Choose the Amazon weekly performance file.");
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".csv") && !lower.endsWith(".xlsx") && !lower.endsWith(".pdf")) {
      throw new ApiError(400, "Upload the Amazon weekly CSV, Excel, or PDF.");
    }
    if (file.size > MAX_BYTES) {
      throw new ApiError(400, "The performance file is too large.");
    }

    const weekHint = form.get("week");
    const capture = await importPerformanceWeekFile({
      tenantId,
      importedByUserId: user.id,
      fileName: file.name,
      data: Buffer.from(await file.arrayBuffer()),
      weekHint: typeof weekHint === "string" ? weekHint : null,
    });

    const auditMeta = getRequestAuditMeta(request);
    recordAuditLog({
      tenantId,
      userId: user.id,
      action: AUDIT_ACTIONS.AMAZON_PAGE_IMPORTED,
      entityType: AUDIT_ENTITY_TYPES.AMAZON_IMPORT,
      entityId: capture.id,
      ipAndDevice: auditMeta.ipAndDevice,
      afterData: {
        kind: capture.kind,
        itemCount: capture.itemCount,
        summary: capture.summary,
        source: "performance-week-file",
      },
    });

    return jsonCreated(capture);
  } catch (error) {
    return handleApiError(error);
  }
}
