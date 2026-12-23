"use client";

import { useState } from "react";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import {
  SettingsCard,
  SettingsField,
  SettingsPageHeader,
  SettingsSaveRow,
  SettingsSelect,
} from "@/components/settings/shell/settings-ui";
import {
  AI_ASSISTANT_CAPABILITY_GROUPS,
  AI_ASSISTANT_CAPABILITY_META,
  AI_ASSISTANT_LOOKBACK_OPTIONS,
  AI_ASSISTANT_METRIC_OPTIONS,
} from "@/lib/ops-settings/ai-assistant-defaults";
import type {
  AiAssistantCapabilityId,
  AiAssistantSettings,
  OpsSettingsRecord,
} from "@/lib/ops-settings/types";

export function AiAssistantSettingsPanel({ initial }: { initial: OpsSettingsRecord }) {
  const { saving, message, error, save } = useOpsSettings(initial);
  const [ai, setAi] = useState<AiAssistantSettings>(initial.aiAssistant);

  function persist(snapshot: AiAssistantSettings) {
    return save({ aiAssistant: snapshot }, "AI assistant preferences saved.").then((updated) => {
      if (updated) setAi(updated.aiAssistant);
    });
  }

  function setCapability(id: AiAssistantCapabilityId, enabled: boolean) {
    setAi({
      ...ai,
      capabilities: { ...ai.capabilities, [id]: enabled },
    });
  }

  return (
    <div className="space-y-6">
      <SettingsPageHeader title="AI assistant" />

      <SettingsCard title="AI assistant preferences">
        <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
          These defaults shape how the assistant answers ambiguous questions like &quot;who is my
          worst performer?&quot;. A metric or period the question names explicitly always wins.
          While no default metric is set, the assistant asks instead of guessing.
        </p>

        <div className="grid gap-6 md:grid-cols-2">
          <SettingsField
            label="Default performance metric"
            hint="What &quot;worst performer&quot; or &quot;who is struggling&quot; should rank on."
          >
            <SettingsSelect
              value={ai.defaultPerformanceMetric}
              onChange={(e) =>
                setAi({ ...ai, defaultPerformanceMetric: e.target.value })
              }
            >
              {AI_ASSISTANT_METRIC_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SettingsSelect>
          </SettingsField>

          <SettingsField
            label="Default lookback window"
            hint="Used when a question doesn't name a period (&quot;how are my drivers doing?&quot;)."
          >
            <SettingsSelect
              value={ai.defaultLookbackWindow}
              onChange={(e) =>
                setAi({ ...ai, defaultLookbackWindow: e.target.value })
              }
            >
              {AI_ASSISTANT_LOOKBACK_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SettingsSelect>
          </SettingsField>
        </div>

        <h3 className="mb-2 mt-8 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Enabled capabilities
        </h3>
        <p className="mb-4 text-xs text-muted-foreground">
          Turn off areas the assistant should not query. Reduces noise and cost.
        </p>

        <div className="space-y-8">
          {AI_ASSISTANT_CAPABILITY_GROUPS.map((group) => (
            <section key={group.title}>
              <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-navy">
                {group.title}
              </h4>
              <ul className="space-y-3">
                {group.ids.map((id) => (
                  <li
                    key={id}
                    className="flex items-center justify-between gap-4 border-b border-border py-2 last:border-0"
                  >
                    <span className="text-sm font-medium text-navy">
                      {AI_ASSISTANT_CAPABILITY_META[id].label}
                    </span>
                    <label className="relative inline-flex cursor-pointer items-center">
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={Boolean(ai.capabilities[id])}
                        onChange={(e) => setCapability(id, e.target.checked)}
                      />
                      <span className="h-6 w-11 rounded-full bg-muted after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:bg-violet-600 peer-checked:after:translate-x-full" />
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="mt-8">
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            label="Save preferences"
            onSave={() => persist(ai)}
          />
        </div>
      </SettingsCard>
    </div>
  );
}