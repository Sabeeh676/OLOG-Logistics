import { handleApiError } from "@/lib/api/errors";
import { requireReportsReadAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import {
  getLicenseComplianceReport,
  licenseComplianceReportToCsv,
} from "@/lib/reports/license-compliance";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { reportFormatSchema } from "@/lib/validations/reports";

export async function GET(request: Request) {
  try {
    await requireReportsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const { format } = reportFormatSchema.parse({
      format: searchParams.get("format") ?? undefined,
    });

    const report = await getLicenseComplianceReport(tenantId);

    if (format === "csv") {
      const csv = licenseComplianceReportToCsv(report);
      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="olog-license-compliance-report.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return jsonOk({ report });
  } catch (error) {
    return handleApiError(error);
  }
}
