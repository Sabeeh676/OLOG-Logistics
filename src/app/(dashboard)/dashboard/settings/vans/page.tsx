import { VansSettingsPanel } from "@/components/settings/vans/vans-settings-panel";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";

export default async function VansSettingsPage() {
  const { tenantId, ops } = await loadSettingsPageContext();
  if (!tenantId || !ops) return null;
  return <VansSettingsPanel initial={ops} />;
}