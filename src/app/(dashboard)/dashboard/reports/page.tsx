import { ReportsModule } from "@/components/reports/reports-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { serializeDepartment } from "@/lib/departments/types";
import { serializeLocation } from "@/lib/locations/types";
import { prisma } from "@/lib/prisma";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import {
  getPayPeriodBounds,
  toDateInputValue,
} from "@/lib/timesheets/pay-period";

export default async function ReportsPage() {
  const session = await enforceRouteAccess("/dashboard/reports");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Operations Reports</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a tenant context to view reports.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);

  const bounds = getPayPeriodBounds();
  const [locations, departments] = await Promise.all([
    prisma.location.findMany({
      where: { tenantId, isActive: true },
      orderBy: { name: "asc" },
    }),
    prisma.department.findMany({
      where: { tenantId, isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <ReportsModule
      defaultStartDate={toDateInputValue(bounds.periodStart)}
      defaultEndDate={toDateInputValue(bounds.periodEnd)}
      tenantName={session.user.tenantName}
      locations={locations.map(serializeLocation)}
      departments={departments.map(serializeDepartment)}
    />
  );
}
