import { ChecklistSettingsPanel } from "@/components/settings/checklist/checklist-settings-panel";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";

export default async function ChecklistSettingsPage() {
  const { tenantId, ops } = await loadSettingsPageContext();
  if (!tenantId || !ops) return null;
  return <ChecklistSettingsPanel initial={ops} />;
}