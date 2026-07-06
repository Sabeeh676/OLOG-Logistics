"use client";

import { LayoutGrid } from "lucide-react";
import { useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  TENANT_MODULE_DEFINITIONS,
  TENANT_MODULE_SLUGS,
  type TenantModuleMap,
  type TenantModuleSlug,
} from "@/lib/modules/registry";
import type { TenantSettingsRecord } from "@/lib/tenant-settings/types";

type ModulesSettingsPanelProps = {
  initialSettings: TenantSettingsRecord;
  onSettingsChange: (settings: TenantSettingsRecord) => void;
};

export function ModulesSettingsPanel({
  initialSettings,
  onSettingsChange,
}: ModulesSettingsPanelProps) {
  const [modules, setModules] = useState<TenantModuleMap>(
    initialSettings.enabledModules
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function toggleModule(slug: TenantModuleSlug, enabled: boolean) {
    setModules((current) => ({ ...current, [slug]: enabled }));
  }

  async function saveModules(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const patch = Object.fromEntries(
        TENANT_MODULE_SLUGS.map((slug) => [slug, modules[slug]])
      ) as Partial<TenantModuleMap>;

      const updated = await apiClient<TenantSettingsRecord>(
        "/api/v1/tenant-settings",
        {
          method: "PATCH",
          body: JSON.stringify({ enabledModules: patch }),
        }
      );

      setModules(updated.enabledModules);
      onSettingsChange(updated);
      setMessage("Module settings saved. Menus update on next page load.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save modules.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={saveModules}
      className="max-w-3xl rounded-2xl border border-border bg-white p-6 shadow-sm"
    >
      <div className="mb-6 flex items-start gap-3">
        <div className="rounded-lg bg-orange/10 p-2 text-orange">
          <LayoutGrid className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-navy">Platform modules</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Turn features on or off for your whole company. Disabled modules are
            hidden from menus and blocked in the mobile app. Security Profiles
            still control who can use each enabled module.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {TENANT_MODULE_DEFINITIONS.map((definition) => (
          <label
            key={definition.slug}
            className="flex items-start gap-3 rounded-xl border border-border bg-canvas px-4 py-3"
          >
            <input
              type="checkbox"
              checked={modules[definition.slug]}
              onChange={(e) => toggleModule(definition.slug, e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-border text-orange focus:ring-orange"
            />
            <span>
              <span className="block text-sm font-medium text-navy">
                {definition.label}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {definition.description}
              </span>
            </span>
          </label>
        ))}
      </div>

      {error && (
        <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {message}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="mt-6 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
      >
        {saving ? "Saving…" : "Save modules"}
      </button>
    </form>
  );
}
