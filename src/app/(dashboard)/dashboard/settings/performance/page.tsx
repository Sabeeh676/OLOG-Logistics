import { Suspense } from "react";
import { PerformanceCoachingSettingsPanel } from "@/components/settings/performance/performance-coaching-settings-panel";
import { env } from "@/lib/env";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";
import { prisma, withPrismaRetry } from "@/lib/prisma";

export default async function PerformanceSettingsPage() {
  const { tenantId, ops } = await loadSettingsPageContext();

  if (!tenantId || !ops) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Performance & coaching</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company tenant to manage settings.
        </p>
      </div>
    );
  }

  const employees = await withPrismaRetry(() =>
    prisma.employee.findMany({
      where: { tenantId, isActive: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      take: 500,
      select: { id: true, firstName: true, lastName: true },
    })
  );

  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">Loading performance settings…</p>}
    >
      <PerformanceCoachingSettingsPanel
        initial={ops}
        textingConfigured={env.sms.enabled}
        employees={employees.map((row) => ({
          id: row.id,
          name: `${row.firstName} ${row.lastName}`.trim(),
        }))}
      />
    </Suspense>
  );
}