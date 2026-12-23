import { DispatchAssistantSettingsPanel } from "@/components/settings/dispatch-assistant/dispatch-assistant-settings-panel";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";
import { prisma, withPrismaRetry } from "@/lib/prisma";

export default async function DispatchAssistantSettingsPage() {
  const { tenantId, ops } = await loadSettingsPageContext();

  if (!tenantId || !ops) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Dispatch assistant</h2>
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
    <DispatchAssistantSettingsPanel
      initial={ops}
      employees={employees.map((row) => ({
        id: row.id,
        name: `${row.firstName} ${row.lastName}`.trim(),
      }))}
    />
  );
}