"use client";

import { ChevronDown, ChevronUp, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  getConfigurableNavItems,
  type ConfigurableNavItem,
} from "@/lib/navigation/configurable-nav";
import type { TenantSettingsRecord } from "@/lib/tenant-settings/types";
import { cn } from "@/lib/utils";

type NavigationSettingsPanelProps = {
  initialSettings: TenantSettingsRecord;
  onSettingsChange: (settings: TenantSettingsRecord) => void;
};

function moveItem(
  items: ConfigurableNavItem[],
  index: number,
  direction: -1 | 1
): ConfigurableNavItem[] {
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= items.length) {
    return items;
  }

  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(nextIndex, 0, moved);
  return next;
}

export function NavigationSettingsPanel({
  initialSettings,
  onSettingsChange,
}: NavigationSettingsPanelProps) {
  const router = useRouter();
  const [items, setItems] = useState<ConfigurableNavItem[]>(() =>
    getConfigurableNavItems(initialSettings.navOrder)
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function saveOrder(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const updated = await apiClient<TenantSettingsRecord>(
        "/api/v1/tenant-settings",
        {
          method: "PATCH",
          body: JSON.stringify({
            navOrder: items.map((item) => item.href),
          }),
        }
      );

      setItems(getConfigurableNavItems(updated.navOrder));
      onSettingsChange(updated);
      router.refresh();
      setMessage("Menu order saved. The sidebar updates immediately.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save menu order.");
    } finally {
      setSaving(false);
    }
  }

  function resetDefault() {
    setItems(getConfigurableNavItems(null));
    setMessage("");
    setError("");
  }

  return (
    <form
      onSubmit={saveOrder}
      className="max-w-3xl rounded-2xl border border-border bg-white p-6 shadow-sm"
    >
      <div className="mb-6 flex items-start gap-3">
        <div className="rounded-lg bg-orange/10 p-2 text-orange">
          <Settings2 className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-navy">Sidebar menu order</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Move menu items up or down. This order applies company-wide for
            everyone who can see each item. You can also use{" "}
            <span className="font-medium text-navy">Reorder menu</span> at the
            bottom of the left sidebar.
          </p>
        </div>
      </div>

      <ul className="space-y-2">
        {items.map((item, index) => (
          <li
            key={item.href}
            className="flex items-center gap-3 rounded-xl border border-border bg-canvas px-3 py-2.5"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-semibold text-muted-foreground">
              {index + 1}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-navy">
              {item.label}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label={`Move ${item.label} up`}
                disabled={index === 0}
                onClick={() => setItems((current) => moveItem(current, index, -1))}
                className={cn(
                  "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-white text-navy transition-colors",
                  index === 0
                    ? "cursor-not-allowed opacity-40"
                    : "hover:border-orange hover:text-orange"
                )}
              >
                <ChevronUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={`Move ${item.label} down`}
                disabled={index === items.length - 1}
                onClick={() => setItems((current) => moveItem(current, index, 1))}
                className={cn(
                  "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-white text-navy transition-colors",
                  index === items.length - 1
                    ? "cursor-not-allowed opacity-40"
                    : "hover:border-orange hover:text-orange"
                )}
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      {error && (
        <p className="mt-4 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-4 text-sm text-emerald-700" role="status">
          {message}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-white hover:bg-orange/90 disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save menu order"}
        </button>
        <button
          type="button"
          onClick={resetDefault}
          disabled={saving}
          className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-navy hover:bg-muted disabled:opacity-60"
        >
          Reset to default
        </button>
      </div>
    </form>
  );
}
