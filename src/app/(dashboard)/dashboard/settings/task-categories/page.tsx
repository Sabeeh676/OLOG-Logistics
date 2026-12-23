import { TaskCategoriesPanel } from "@/components/settings/task-categories/task-categories-panel";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";

export default async function TaskCategoriesSettingsPage() {
  const { tenantId, ops } = await loadSettingsPageContext();
  if (!tenantId || !ops) return null;
  return <TaskCategoriesPanel initial={ops} />;
}