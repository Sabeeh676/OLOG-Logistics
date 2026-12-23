"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import {
  SettingsAlert,
  SettingsCard,
  SettingsField,
  SettingsInput,
  SettingsPageHeader,
  SettingsSaveRow,
  SettingsSelect,
  SettingsTabs,
} from "@/components/settings/shell/settings-ui";
import type { ChecklistItemRecord, OpsSettingsRecord } from "@/lib/ops-settings/types";

type Section = "pre" | "post";

function newItem(): ChecklistItemRecord {
  return {
    id: crypto.randomUUID(),
    prompt: "New question",
    icon: "clipboard",
    goodAnswer: "yes",
    active: true,
  };
}

function ChecklistSection({
  title,
  description,
  items,
  onChange,
}: {
  title: string;
  description: string;
  items: ChecklistItemRecord[];
  onChange: (items: ChecklistItemRecord[]) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-navy">{title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => onChange([...items, newItem()])}
          className="inline-flex items-center gap-2 rounded-lg bg-navy px-3 py-2 text-sm font-medium text-white"
        >
          <Plus className="h-4 w-4" />
          Add item
        </button>
      </div>
      {items.map((item) => (
        <div key={item.id} className="rounded-lg border border-border p-4">
          <div className="grid gap-3 md:grid-cols-[1fr_120px_100px_auto]">
            <SettingsField label="Question">
              <SettingsInput
                value={item.prompt}
                onChange={(e) =>
                  onChange(
                    items.map((row) =>
                      row.id === item.id ? { ...row, prompt: e.target.value } : row
                    )
                  )
                }
              />
            </SettingsField>
            <SettingsField label="Good answer">
              <SettingsSelect
                value={item.goodAnswer}
                onChange={(e) =>
                  onChange(
                    items.map((row) =>
                      row.id === item.id
                        ? { ...row, goodAnswer: e.target.value as "yes" | "no" }
                        : row
                    )
                  )
                }
              >
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </SettingsSelect>
            </SettingsField>
            <label className="flex items-end gap-2 pb-2 text-sm">
              <input
                type="checkbox"
                checked={item.active}
                onChange={(e) =>
                  onChange(
                    items.map((row) =>
                      row.id === item.id ? { ...row, active: e.target.checked } : row
                    )
                  )
                }
              />
              Active
            </label>
            <button
              type="button"
              className="inline-flex items-center gap-1 self-end rounded-lg border border-red-200 px-2 py-2 text-sm text-red-700"
              onClick={() => onChange(items.filter((row) => row.id !== item.id))}
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChecklistSettingsPanel({ initial }: { initial: OpsSettingsRecord }) {
  const { settings, saving, message, error, save } = useOpsSettings(initial);
  const [section, setSection] = useState<Section>("pre");
  const [checklist, setChecklist] = useState(settings.checklist);

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Driver checklist"
        description="Pre-shift and post-shift questions drivers answer in the mobile app."
      />

      <SettingsTabs
        active={section}
        onChange={(id) => setSection(id as Section)}
        tabs={[
          { id: "pre", label: "Pre-shift check" },
          { id: "post", label: "Post-shift check" },
        ]}
      />

      <SettingsCard>
        {section === "pre" ? (
          <ChecklistSection
            title="Pre-shift check"
            description="Questions drivers answer when they pick the van up."
            items={checklist.preShift}
            onChange={(preShift) => setChecklist({ ...checklist, preShift })}
          />
        ) : (
          <ChecklistSection
            title="Post-shift check"
            description="Questions drivers answer when they bring the van back."
            items={checklist.postShift}
            onChange={(postShift) => setChecklist({ ...checklist, postShift })}
          />
        )}
        <div className="mt-6 border-t border-border pt-4">
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            onSave={() => save({ checklist }, "Checklist saved.")}
          />
        </div>
      </SettingsCard>

      <SettingsAlert>
        Turn post-shift checks on once your drivers have an updated OLOG mobile app.
      </SettingsAlert>
    </div>
  );
}