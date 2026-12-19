import { ApiError, handleApiError } from "@/lib/api/errors";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { jsonCreated } from "@/lib/api/response";
import { importDvicTimes } from "@/lib/amazon-imports/service";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { resolveTenantId } from "@/lib/tenant/context";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { importDvicTimesSchema } from "@/lib/validations/amazon-imports";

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

    const body = importDvicTimesSchema.parse(await request.json());
    if (body.items.length === 0) {
      throw new ApiError(400, "No inspection times were sent.");
    }

    const capture = await importDvicTimes({
      tenantId,
      importedByUserId: user.id,
      items: body.items.map((item) => ({
        label: item.label,
        detail: item.detail ?? null,
        driver: item.driver ?? null,
        date: item.date ?? null,
        fleetType: item.fleetType ?? null,
        seconds: item.seconds ?? null,
        van: item.van ?? null,
      })),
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
        source: "dvic-by-van",
      },
    });

    return jsonCreated(capture);
  } catch (error) {
    return handleApiError(error);
  }
}
