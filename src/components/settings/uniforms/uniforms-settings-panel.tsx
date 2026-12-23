"use client";

import { useState } from "react";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import {
  SettingsCard,
  SettingsField,
  SettingsInput,
  SettingsPageHeader,
  SettingsSaveRow,
  SettingsSelect,
  SettingsTabs,
} from "@/components/settings/shell/settings-ui";
import type {
  OpsSettingsRecord,
  UniformItemRecord,
  UniformKitRecord,
  UniformsSettings,
} from "@/lib/ops-settings/types";

type TabId = "items" | "kits";

export function UniformsSettingsPanel({ initial }: { initial: OpsSettingsRecord }) {
  const { settings, saving, message, error, save } = useOpsSettings(initial);
  const [tab, setTab] = useState<TabId>("items");
  const [uniforms, setUniforms] = useState<UniformsSettings>(settings.uniforms);
  const [newItemName, setNewItemName] = useState("");
  const [newKitName, setNewKitName] = useState("");
  const [sizeDraft, setSizeDraft] = useState<Record<string, string>>({});
  const [kitItemPick, setKitItemPick] = useState<Record<string, string>>({});

  const stations = settings.stations;

  const persist = () =>
    save({ uniforms }, "Uniforms saved.").then((updated) => {
      if (updated) setUniforms(updated.uniforms);
    });

  function addItem() {
    const name = newItemName.trim();
    if (!name) return;
    setUniforms({
      ...uniforms,
      items: [
        ...uniforms.items,
        { id: crypto.randomUUID(), name, active: true, sizes: [] },
      ],
    });
    setNewItemName("");
  }

  function addKit() {
    const name = newKitName.trim();
    if (!name) return;
    setUniforms({
      ...uniforms,
      kits: [
        ...uniforms.kits,
        { id: crypto.randomUUID(), name, active: true, stationCodes: [], itemIds: [] },
      ],
    });
    setNewKitName("");
  }

  function updateItem(id: string, patch: Partial<UniformItemRecord>) {
    setUniforms({
      ...uniforms,
      items: uniforms.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  }

  function addSize(itemId: string) {
    const label = (sizeDraft[itemId] ?? "").trim();
    if (!label) return;
    setUniforms({
      ...uniforms,
      items: uniforms.items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              sizes: [
                ...item.sizes,
                { id: crypto.randomUUID(), label, active: true },
              ],
            }
          : item
      ),
    });
    setSizeDraft({ ...sizeDraft, [itemId]: "" });
  }

  function updateKit(id: string, patch: Partial<UniformKitRecord>) {
    setUniforms({
      ...uniforms,
      kits: uniforms.kits.map((kit) => (kit.id === id ? { ...kit, ...patch } : kit)),
    });
  }

  function addItemToKit(kitId: string) {
    const itemId = kitItemPick[kitId];
    if (!itemId) return;
    const kit = uniforms.kits.find((k) => k.id === kitId);
    if (!kit || kit.itemIds.includes(itemId)) return;
    updateKit(kitId, { itemIds: [...kit.itemIds, itemId] });
    setKitItemPick({ ...kitItemPick, [kitId]: "" });
  }

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Uniforms"
        description="Items, sizes, and kits. Stock and hand-outs are tracked on Team → Uniforms (coming on HR)."
      />

      <SettingsTabs
        active={tab}
        onChange={(id) => setTab(id as TabId)}
        tabs={[
          { id: "items", label: "Items & sizes" },
          { id: "kits", label: "Kits" },
        ]}
      />

      {tab === "items" ? (
        <SettingsCard
          title="Items & sizes"
          description="What you hand out, and the sizes of each. Deactivating hides an item or size from handing out and keeps its history. Nothing is deleted."
        >
          {uniforms.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No items yet. Add your first one below.
            </p>
          ) : (
            <ul className="space-y-4">
              {uniforms.items.map((item) => (
                <li key={item.id} className="rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-base font-semibold text-navy">
                      {item.name}
                      {!item.active ? (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          (inactive)
                        </span>
                      ) : null}
                    </span>
                    <SettingsBlock className="flex gap-2">
                      <button
                        type="button"
                        className="text-sm text-navy underline"
                        onClick={() => {
                          const name = window.prompt("Rename item", item.name);
                          if (name?.trim()) updateItem(item.id, { name: name.trim() });
                        }}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        className="text-sm text-navy underline"
                        onClick={() => updateItem(item.id, { active: !item.active })}
                      >
                        {item.active ? "Deactivate" : "Activate"}
                      </button>
                    </SettingsBlock>
                  </div>
                  {item.sizes.length === 0 ? (
                    <p className="mt-2 text-sm text-muted-foreground">No sizes yet.</p>
                  ) : (
                    <ul className="mt-2 flex flex-wrap gap-2 text-sm">
                      {item.sizes.map((size) => (
                        <li
                          key={size.id}
                          className="rounded-full border border-border px-2 py-0.5"
                        >
                          {size.label}
                          {!size.active ? " (inactive)" : ""}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <SettingsInput
                      className="max-w-[140px]"
                      placeholder="Add size"
                      value={sizeDraft[item.id] ?? ""}
                      onChange={(e) =>
                        setSizeDraft({ ...sizeDraft, [item.id]: e.target.value })
                      }
                    />
                    <button
                      type="button"
                      className="rounded-lg border border-border px-3 py-2 text-sm font-medium"
                      onClick={() => addSize(item.id)}
                    >
                      Add
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6 border-t border-border pt-4">
            <SettingsField label="New item">
              <div className="flex flex-wrap gap-2">
                <SettingsInput
                  className="max-w-xs"
                  placeholder="e.g. Jacket"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                />
                <button
                  type="button"
                  onClick={addItem}
                  className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white"
                >
                  Add item
                </button>
              </div>
            </SettingsField>
          </div>

          <div className="mt-4">
            <SettingsSaveRow saving={saving} message={message} error={error} onSave={() => persist()} />
          </div>
        </SettingsCard>
      ) : (
        <SettingsCard
          title="Kits"
          description="What an active driver must hold to count as having a uniform, in any size. Each station has one active kit, managed on Team → Uniforms."
        >
          {uniforms.kits.length === 0 ? (
            <p className="text-sm text-muted-foreground">No kits yet. Add one below.</p>
          ) : (
            <ul className="space-y-4">
              {uniforms.kits.map((kit) => {
                const activeStations =
                  kit.stationCodes.length === 0
                    ? "none"
                    : kit.stationCodes
                        .map(
                          (code) =>
                            stations.find((s) => s.code === code)?.name ?? code
                        )
                        .join(", ");
                const kitItems = kit.itemIds
                  .map((id) => uniforms.items.find((i) => i.id === id)?.name)
                  .filter(Boolean);
                return (
                  <li key={kit.id} className="rounded-lg border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-navy">{kit.name}</p>
                        <p className="text-sm text-muted-foreground">
                          Active at: {activeStations}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="text-sm text-navy underline"
                        onClick={() => updateKit(kit.id, { active: !kit.active })}
                      >
                        {kit.active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                    {kitItems.length === 0 ? (
                      <p className="mt-2 text-sm text-muted-foreground">
                        No items: everyone counts as complete.
                      </p>
                    ) : (
                      <p className="mt-2 text-sm text-navy">{kitItems.join(", ")}</p>
                    )}
                    <SettingsBlock className="mt-3 flex flex-wrap items-center gap-2">
                      <SettingsSelect
                        className="max-w-[200px]"
                        value={kitItemPick[kit.id] ?? ""}
                        onChange={(e) =>
                          setKitItemPick({ ...kitItemPick, [kit.id]: e.target.value })
                        }
                      >
                        <option value="">Select item…</option>
                        {uniforms.items
                          .filter((i) => i.active)
                          .map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.name}
                            </option>
                          ))}
                      </SettingsSelect>
                      <button
                        type="button"
                        className="rounded-lg border border-border px-3 py-2 text-sm"
                        onClick={() => addItemToKit(kit.id)}
                      >
                        Add item
                      </button>
                      <SettingsSelect
                        className="max-w-[180px]"
                        value={kit.stationCodes[0] ?? ""}
                        onChange={(e) => {
                          const code = e.target.value;
                          updateKit(kit.id, {
                            stationCodes: code ? [code] : [],
                          });
                        }}
                      >
                        <option value="">Active at station…</option>
                        {stations.map((s) => (
                          <option key={s.id} value={s.code}>
                            {s.name}
                          </option>
                        ))}
                      </SettingsSelect>
                    </SettingsBlock>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-6 border-t border-border pt-4">
            <SettingsField label="New kit">
              <div className="flex flex-wrap gap-2">
                <SettingsInput
                  className="max-w-xs"
                  placeholder="e.g. Winter kit"
                  value={newKitName}
                  onChange={(e) => setNewKitName(e.target.value)}
                />
                <button
                  type="button"
                  onClick={addKit}
                  className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white"
                >
                  Add kit
                </button>
              </div>
            </SettingsField>
          </div>

          <div className="mt-4">
            <SettingsSaveRow saving={saving} message={message} error={error} onSave={() => persist()} />
          </div>
        </SettingsCard>
      )}
    </div>
  );
}

function SettingsBlock({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={className}>{children}</div>;
}