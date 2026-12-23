import { ApiError, handleApiError } from "@/lib/api/errors";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { jsonCreated } from "@/lib/api/response";
import { importFleetInvoicesBundle } from "@/lib/amazon-imports/service";
import type { FleetInvoiceSlot, FleetInvoicesBundleMeta } from "@/lib/amazon-imports/fleet-invoices";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { resolveTenantId } from "@/lib/tenant/context";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

const MAX_BYTES = 25 * 1024 * 1024;
const SLOTS: FleetInvoiceSlot[] = ["prepayment", "reconciliation"];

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
    const metaRaw = form.get("meta");
    if (typeof metaRaw !== "string") {
      throw new ApiError(400, "Fleet invoice metadata is missing.");
    }

    let meta: FleetInvoicesBundleMeta;
    try {
      meta = JSON.parse(metaRaw) as FleetInvoicesBundleMeta;
    } catch {
      throw new ApiError(400, "Fleet invoice metadata is invalid.");
    }

    if (!meta.month || !meta.stationCode || !meta.files) {
      throw new ApiError(400, "Fleet invoices are missing the month or station.");
    }

    const binaries: Partial<
      Record<FleetInvoiceSlot, { fileName: string; data: Buffer; mime: string }>
    > = {};

    for (const slot of SLOTS) {
      const file = form.get(slot);
      if (!(file instanceof File) || file.size === 0) continue;
      if (file.size > MAX_BYTES) {
        throw new ApiError(400, `The ${slot} file is too large.`);
      }
      binaries[slot] = {
        fileName: file.name,
        data: Buffer.from(await file.arrayBuffer()),
        mime: file.type || "text/csv",
      };
    }

    const capture = await importFleetInvoicesBundle({
      tenantId,
      importedByUserId: user.id,
      meta,
      binaries,
    });

    const auditMeta = getRequestAuditMeta(request);
    recordAuditLog({
      tenantId,
      userId: user.id,
      action: AUDIT_ACTIONS.AMAZON_PAGE_IMPORTED,
      entityType: AUDIT_ENTITY_TYPES.AMAZON_IMPORT,
      entityId: capture.id,
      ipAndDevice: auditMeta.ipAndDevice,
      afterData: { kind: capture.kind, summary: capture.summary },
    });

    return jsonCreated(capture);
  } catch (error) {
    return handleApiError(error);
  }
}