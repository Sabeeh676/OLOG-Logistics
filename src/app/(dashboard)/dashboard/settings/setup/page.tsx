import { SetupSettingsPanel } from "@/components/settings/setup/setup-settings-panel";
import { loadSetupStats } from "@/lib/settings/setup-stats";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";

export default async function SetupSettingsPage() {
  const { tenantId, ops } = await loadSettingsPageContext();

  if (!tenantId || !ops) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Settings</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company tenant to manage settings.
        </p>
      </div>
    );
  }

  const stats = await loadSetupStats(tenantId);

  return <SetupSettingsPanel initial={ops} stats={stats} />;
}