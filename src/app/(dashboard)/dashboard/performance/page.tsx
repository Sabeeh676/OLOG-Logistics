import { PerformanceModule } from "@/components/performance/performance-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { ensureAmazonPerformanceSchema } from "@/lib/db/ensure-amazon-performance-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function PerformancePage() {
  const session = await enforceRouteAccess("/dashboard/performance");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Performance</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company to view Amazon performance.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);
  await ensureAmazonPerformanceSchema();

  const canManage =
    session.user.role === "COMPANY_ADMIN" ||
    session.user.role === "SUPERVISOR" ||
    session.user.permissions?.["reports.view"] === true;

  return (
    <PerformanceModule
      canManage={canManage}
      canOpenDvic={
        session.user.role === "COMPANY_ADMIN" || session.user.role === "SUPERVISOR"
      }
      tenantName={session.user.tenantName}
    />
  );
}
