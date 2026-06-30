import { PayrollModule } from "@/components/payroll/payroll-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import {
  getPayPeriodBounds,
  toDateInputValue,
} from "@/lib/timesheets/pay-period";
import { getTenantDefaultPayrollFormat } from "@/lib/payroll/integration";
import type { PayrollExportFormat } from "@/lib/payroll/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function PayrollPage() {
  const session = await enforceRouteAccess("/dashboard/payroll");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Payroll Export</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a tenant context to export payroll data.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);

  const [bounds, defaultFormat] = await Promise.all([
    Promise.resolve(getPayPeriodBounds()),
    getTenantDefaultPayrollFormat(tenantId),
  ]);

  return (
    <PayrollModule
      defaultPeriodStart={toDateInputValue(bounds.periodStart)}
      defaultPeriodEnd={toDateInputValue(bounds.periodEnd)}
      defaultFormat={defaultFormat as PayrollExportFormat}
      tenantName={session.user.tenantName}
    />
  );
}
