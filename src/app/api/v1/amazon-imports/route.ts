import { ApiError, handleApiError } from "@/lib/api/errors";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { isAmazonImportKind } from "@/lib/amazon-imports/read";
import {
  importAmazonPage,
  listAmazonImportCaptures,
} from "@/lib/amazon-imports/service";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { ensureAmazonPerformanceSchema } from "@/lib/db/ensure-amazon-performance-schema";
import { resolveTenantId } from "@/lib/tenant/context";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { importAmazonPageSchema } from "@/lib/validations/amazon-imports";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

export async function GET(request: Request) {
  try {
    await requireApiRoles(["COMPANY_ADMIN", "SUPERVISOR"]);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureAmazonImportSchema();

    const kindParam = new URL(request.url).searchParams.get("kind");
    if (kindParam && !isAmazonImportKind(kindParam)) {
      throw new ApiError(400, "Unknown import type.");
    }

    const imports = await listAmazonImportCaptures(tenantId, {
      kind: kindParam && isAmazonImportKind(kindParam) ? kindParam : undefined,
      limit: kindParam ? 8 : 12,
    });
    return jsonOk({ imports });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireApiRoles(["COMPANY_ADMIN", "SUPERVISOR"]);
    const user = await enrichSessionUser(session.user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureAmazonImportSchema();
    await ensureAmazonPerformanceSchema();

    const body = importAmazonPageSchema.parse(await request.json());
    const capture = await importAmazonPage({
      tenantId,
      importedByUserId: user.id,
      sourceUrl: body.sourceUrl,
      pageTitle: body.pageTitle,
      rawText: body.rawText,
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
      },
    });

    return jsonCreated(capture);
  } catch (error) {
    return handleApiError(error);
  }
}
