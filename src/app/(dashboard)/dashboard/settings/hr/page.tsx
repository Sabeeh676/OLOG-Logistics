import { Suspense } from "react";
import { HrStaffingSettingsPanel } from "@/components/settings/hr/hr-staffing-settings-panel";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";
import { prisma, withPrismaRetry } from "@/lib/prisma";

export default async function HrSettingsPage() {
  const { tenantId, ops } = await loadSettingsPageContext();

  if (!tenantId || !ops) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">HR & staffing</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company tenant to manage settings.
        </p>
      </div>
    );
  }

  const employees = await withPrismaRetry(() =>
    prisma.employee.findMany({
      where: { tenantId },
      orderBy: { lastName: "asc" },
      take: 200,
      select: { id: true, firstName: true, lastName: true },
    })
  );

  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading HR settings…</p>}>
      <HrStaffingSettingsPanel
        initial={ops}
        employees={employees.map((row) => ({
          id: row.id,
          name: `${row.firstName} ${row.lastName}`.trim(),
        }))}
      />
    </Suspense>
  );
}