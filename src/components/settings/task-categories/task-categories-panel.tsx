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
} from "@/components/settings/shell/settings-ui";
import type { OpsSettingsRecord, TaskCategoryRecord } from "@/lib/ops-settings/types";

const ICONS = ["shield", "heart", "wallet", "clock", "clipboard", "truck", "alert"];
const COLORS = [
  "#3b82f6",
  "#ec4899",
  "#0d9488",
  "#1e3a5f",
  "#6b7280",
  "#f59e0b",
  "#8b5cf6",
  "#ef4444",
];

export function TaskCategoriesPanel({ initial }: { initial: OpsSettingsRecord }) {
  const { settings, saving, message, error, save } = useOpsSettings(initial);
  const [categories, setCategories] = useState(settings.taskCategories);

  function addCategory() {
    setCategories((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: "New category",
        icon: "clipboard",
        color: COLORS[0],
        driverApp: true,
        active: true,
      },
    ]);
  }

  function updateCategory(id: string, patch: Partial<TaskCategoryRecord>) {
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  function removeCategory(id: string) {
    setCategories((prev) => prev.filter((c) => c.id !== id));
  }

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Task categories"
        description="Categories shown to drivers in the phone app and used to organize tasks."
        action={
          <button
            type="button"
            onClick={addCategory}
            className="inline-flex items-center gap-2 rounded-lg bg-navy px-3 py-2 text-sm font-medium text-white"
          >
            <Plus className="h-4 w-4" />
            Add category
          </button>
        }
      />

      <SettingsCard>
        <div className="space-y-4">
          {categories.map((category) => (
            <div
              key={category.id}
              className="grid gap-3 rounded-lg border border-border p-4 md:grid-cols-[1fr_auto_auto_auto_auto]"
            >
              <SettingsField label="Name">
                <SettingsInput
                  value={category.name}
                  onChange={(e) => updateCategory(category.id, { name: e.target.value })}
                />
              </SettingsField>
              <SettingsField label="Icon">
                <SettingsSelect
                  value={category.icon}
                  onChange={(e) => updateCategory(category.id, { icon: e.target.value })}
                >
                  {ICONS.map((icon) => (
                    <option key={icon} value={icon}>
                      {icon}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsField>
              <SettingsField label="Color">
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      title={color}
                      className="h-6 w-6 rounded-full border-2 border-white ring-1 ring-border"
                      style={{ backgroundColor: color }}
                      onClick={() => updateCategory(category.id, { color })}
                    />
                  ))}
                </div>
              </SettingsField>
              <div className="flex flex-col justify-end gap-2 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={category.driverApp}
                    onChange={(e) => updateCategory(category.id, { driverApp: e.target.checked })}
                  />
                  Driver app
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={category.active}
                    onChange={(e) => updateCategory(category.id, { active: e.target.checked })}
                  />
                  Active
                </label>
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => removeCategory(category.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-2 text-sm text-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-6">
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            onSave={() => save({ taskCategories: categories }, "Task categories saved.")}
          />
        </div>
      </SettingsCard>

      <SettingsAlert>
        Categories marked &quot;Driver app&quot; appear when drivers submit an issue. Uncheck to
        hide from drivers while keeping them for office use.
      </SettingsAlert>
    </div>
  );
}