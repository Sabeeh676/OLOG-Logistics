import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { isLikelyAmazonLogisticsUrl } from "@/lib/amazon-performance/parse";
import {
  getLatestAmazonPerformanceSnapshot,
  importAmazonPerformanceSnapshot,
  listAmazonPerformanceSnapshots,
} from "@/lib/amazon-performance/service";
import { loadPerformanceWeekBoard } from "@/lib/amazon-performance/week-board";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { ensureAmazonPerformanceSchema } from "@/lib/db/ensure-amazon-performance-schema";
import { resolveTenantId } from "@/lib/tenant/context";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { importAmazonPerformanceSchema } from "@/lib/validations/amazon-performance";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

export async function GET() {
  try {
    await requireApiRoles(["COMPANY_ADMIN", "SUPERVISOR"]);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureAmazonPerformanceSchema();
    await ensureAmazonImportSchema();

    const snapshots = await listAmazonPerformanceSnapshots(tenantId);
    const latest = snapshots[0] ?? (await getLatestAmazonPerformanceSnapshot(tenantId));
    const board = await loadPerformanceWeekBoard(tenantId);

    return jsonOk({ latest, snapshots, board });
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
    await ensureAmazonPerformanceSchema();

    const body = importAmazonPerformanceSchema.parse(await request.json());
    if (!isLikelyAmazonLogisticsUrl(body.sourceUrl)) {
      throw new ApiError(
        400,
        "This import only accepts pages from logistics.amazon.com."
      );
    }

    const snapshot = await importAmazonPerformanceSnapshot({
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
      action: AUDIT_ACTIONS.AMAZON_PERFORMANCE_IMPORTED,
      entityType: AUDIT_ENTITY_TYPES.AMAZON_PERFORMANCE,
      entityId: snapshot.id,
      ipAndDevice: auditMeta.ipAndDevice,
      afterData: {
        weekKey: snapshot.weekKey,
        overallStanding: snapshot.overallStanding,
        overallScore: snapshot.overallScore,
      },
    });

    return jsonCreated(snapshot);
  } catch (error) {
    return handleApiError(error);
  }
}
