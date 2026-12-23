import { IncidentsSettingsPanel } from "@/components/settings/incidents/incidents-settings-panel";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";

export default async function IncidentsSettingsPage() {
  const { tenantId, ops } = await loadSettingsPageContext();
  if (!tenantId || !ops) return null;
  return <IncidentsSettingsPanel initial={ops} />;
}