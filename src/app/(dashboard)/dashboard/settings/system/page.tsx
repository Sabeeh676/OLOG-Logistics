import { SettingsModule } from "@/components/settings/settings-module";
import { listCompanyHolidays } from "@/lib/holidays/service";
import { listPayrollExportLogs } from "@/lib/payroll/integration";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";
import { serializeLocation } from "@/lib/locations/types";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { getTenantSettings } from "@/lib/tenant-settings/service";
import { listWebhookEndpoints } from "@/lib/webhooks/service";

type SystemSettingsPageProps = {
  searchParams: Promise<{ tab?: string }>;
};

export default async function SystemSettingsPage({
  searchParams,
}: SystemSettingsPageProps) {
  const { tenantId, tenantName } = await loadSettingsPageContext();
  const { tab } = await searchParams;

  if (!tenantId) {
    return null;
  }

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
      tenantName={tenantName}
      initialTab={tab}
      pageTitle="System & payroll"
      pageDescription="Modules, locations, payroll exports, and security — technical company configuration."
    />
  );
}