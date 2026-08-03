import { SettingsModule } from "@/components/settings/settings-module";
import { enforceRoles } from "@/lib/auth/guards";
import { listCompanyHolidays } from "@/lib/holidays/service";
import { listPayrollExportLogs } from "@/lib/payroll/integration";
import { listWebhookEndpoints } from "@/lib/webhooks/service";
import { serializeLocation } from "@/lib/locations/types";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { getTenantSettings } from "@/lib/tenant-settings/service";

type CompanySettingsPageProps = {
  searchParams: Promise<{ tab?: string }>;
};

export default async function CompanySettingsPage({
  searchParams,
}: CompanySettingsPageProps) {
  const session = await enforceRoles(["COMPANY_ADMIN"]);
  const tenantId = session.user.tenantId;
  const { tab } = await searchParams;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Company Settings</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company tenant to manage settings.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);

  const [settings, locations, holidays, webhooks, payrollExportLogs] = await Promise.all([
    getTenantSettings(tenantId),
    withPrismaRetry(() =>
      prisma.location.findMany({
        where: { tenantId },
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
      })
    ),
    listCompanyHolidays(tenantId, { year: new Date().getFullYear(), includeInactive: true }),
    listWebhookEndpoints(tenantId),
    listPayrollExportLogs(tenantId),
  ]);

  return (
    <SettingsModule
      initialSettings={settings}
      initialLocations={locations.map(serializeLocation)}
      initialHolidays={holidays}
      initialWebhooks={webhooks}
      initialPayrollExportLogs={payrollExportLogs}
      tenantName={session.user.tenantName}
      initialTab={tab}
    />
  );
}
