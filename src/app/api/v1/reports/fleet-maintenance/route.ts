import { handleApiError } from "@/lib/api/errors";
import { requireReportsReadAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import type { MaintenanceAlertLevel } from "@/generated/prisma/client";
import type { MileageAlertBand } from "@/lib/fleet/mileage-alert-band";
import {
  fleetMaintenanceReportToCsv,
  getFleetMaintenanceReport,
} from "@/lib/reports/fleet-maintenance";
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
    const alertLevel = searchParams.get("alertLevel") as MaintenanceAlertLevel | null;
    const mileageBand = searchParams.get("mileageBand") as MileageAlertBand | null;

    const report = await getFleetMaintenanceReport(tenantId, {
      alertLevel: alertLevel ?? undefined,
      mileageBand: mileageBand ?? undefined,
    });

    if (format === "csv") {
      const csv = fleetMaintenanceReportToCsv(report);
      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="olog-fleet-maintenance-report.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return jsonOk(report);
  } catch (error) {
    return handleApiError(error);
  }
}
