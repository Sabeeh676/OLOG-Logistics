import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { requirePermission } from "@/lib/security/require-permission";
import { exportPayrollCsv, getPayrollPreview } from "@/lib/payroll/service";
import type { PayrollExportFormat } from "@/lib/payroll/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import {
  payrollExportSchema,
  payrollPreviewQuerySchema,
} from "@/lib/validations/payroll";

function parsePreviewQuery(request: Request) {
  const { searchParams } = new URL(request.url);
  const periodStart = searchParams.get("periodStart");
  const periodEnd = searchParams.get("periodEnd");
  const format = searchParams.get("format") ?? undefined;

  if (!periodStart || !periodEnd) {
    throw new ApiError(400, "periodStart and periodEnd query parameters are required.");
  }

  return payrollPreviewQuerySchema.parse({ periodStart, periodEnd, format });
}

export async function GET(request: Request) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("payroll.export", user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const query = parsePreviewQuery(request);
    const preview = await getPayrollPreview(
      tenantId,
      query.periodStart,
      query.periodEnd,
      (query.format ?? "STANDARD") as PayrollExportFormat
    );

    return jsonOk(preview);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("payroll.export", user);
    const auditMeta = getRequestAuditMeta(request);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const body = payrollExportSchema.parse(await request.json());
    const result = await exportPayrollCsv(
      tenantId,
      body.periodStart,
      body.periodEnd,
      body.format,
      session.user.id
    );

    recordAuditLog({
      tenantId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.PAYROLL_EXPORTED,
      entityType: AUDIT_ENTITY_TYPES.PAYROLL_EXPORT,
      ipAndDevice: auditMeta.ipAndDevice,
      afterData: {
        periodStart: body.periodStart,
        periodEnd: body.periodEnd,
        format: body.format,
        exportedCount: result.exportedCount,
        filename: result.filename,
      },
    });

    return new Response(result.csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "Cache-Control": "no-store",
        "X-Exported-Count": String(result.exportedCount),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
