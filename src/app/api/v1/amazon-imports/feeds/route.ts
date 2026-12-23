import { handleApiError } from "@/lib/api/errors";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { jsonCreated } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { importAmazonFeeds } from "@/lib/amazon-imports/service";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { resolveTenantId } from "@/lib/tenant/context";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { importAmazonFeedsSchema } from "@/lib/validations/amazon-imports";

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

    const body = importAmazonFeedsSchema.parse(await request.json());
    const capture = await importAmazonFeeds({
      tenantId,
      importedByUserId: user.id,
      station: body.station.trim().toUpperCase(),
      boardDate: body.boardDate,
      feeds: body.feeds,
      errors: body.errors,
      skipped: body.skipped,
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