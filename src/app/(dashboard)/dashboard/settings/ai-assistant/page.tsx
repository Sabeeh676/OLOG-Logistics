import { AiAssistantSettingsPanel } from "@/components/settings/ai-assistant/ai-assistant-settings-panel";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";

export default async function AiAssistantSettingsPage() {
  const { tenantId, ops } = await loadSettingsPageContext();

  if (!tenantId || !ops) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">AI assistant</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company tenant to manage settings.
        </p>
      </div>
    );
  }

  return <AiAssistantSettingsPanel initial={ops} />;
}