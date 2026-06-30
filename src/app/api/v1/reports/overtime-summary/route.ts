import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { REPORT_READ_ROLES } from "@/lib/reports/auth";
import {
  getOvertimeSummaryReport,
  overtimeSummaryReportToCsv,
} from "@/lib/reports/overtime-summary";
import { parseReportScope } from "@/lib/reports/scope";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import {
  reportDateRangeSchema,
  reportFormatSchema,
} from "@/lib/validations/reports";

export async function GET(request: Request) {
  try {
    await requireApiRoles(REPORT_READ_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const range = reportDateRangeSchema.parse({
      startDate: searchParams.get("startDate"),
      endDate: searchParams.get("endDate"),
    });
    const scope = parseReportScope(searchParams);
    const { format } = reportFormatSchema.parse({
      format: searchParams.get("format") ?? undefined,
    });

    const report = await getOvertimeSummaryReport(
      tenantId,
      range.startDate,
      range.endDate,
      scope
    );

    if (format === "csv") {
      const csv = overtimeSummaryReportToCsv(report);
      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="olog-overtime-summary-${range.startDate}-${range.endDate}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return jsonOk({ report });
  } catch (error) {
    return handleApiError(error);
  }
}
