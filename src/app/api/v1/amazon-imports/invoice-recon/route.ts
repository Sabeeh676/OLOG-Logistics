import { ApiError, handleApiError } from "@/lib/api/errors";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { loadLatestInvoiceRecon } from "@/lib/amazon-imports/invoice-recon";
import { importInvoiceReconBundle } from "@/lib/amazon-imports/service";
import type { InvoiceReconBundleMeta, InvoiceReconFileSlot } from "@/lib/amazon-imports/invoice-recon";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { resolveTenantId } from "@/lib/tenant/context";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

const MAX_BYTES = 25 * 1024 * 1024;
const SLOTS: InvoiceReconFileSlot[] = ["wst", "capacity", "revenue", "fantastic"];

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

export async function GET() {
  try {
    await requireApiRoles(["COMPANY_ADMIN", "SUPERVISOR"]);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureAmazonImportSchema();
    const latest = await loadLatestInvoiceRecon(tenantId);
    return jsonOk(latest);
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

    const form = await request.formData();
    const metaRaw = form.get("meta");
    if (typeof metaRaw !== "string") {
      throw new ApiError(400, "Invoice recon metadata is missing.");
    }

    let meta: InvoiceReconBundleMeta;
    try {
      meta = JSON.parse(metaRaw) as InvoiceReconBundleMeta;
    } catch {
      throw new ApiError(400, "Invoice recon metadata is invalid.");
    }

    if (!meta.sunday || !meta.stationCode || !meta.files) {
      throw new ApiError(400, "Invoice recon is missing the week or station.");
    }

    const binaries: Partial<
      Record<InvoiceReconFileSlot, { fileName: string; data: Buffer; mime: string }>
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
        mime: file.type || "application/octet-stream",
      };
    }

    const capture = await importInvoiceReconBundle({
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