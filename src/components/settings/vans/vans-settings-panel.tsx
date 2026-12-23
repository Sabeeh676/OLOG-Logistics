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
import { VEHICLE_CLASSES } from "@/lib/ops-settings/defaults";
import type { OpsSettingsRecord } from "@/lib/ops-settings/types";

function secondsToMinSec(total: number): { minutes: number; seconds: number } {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return { minutes, seconds };
}

export function VansSettingsPanel({ initial }: { initial: OpsSettingsRecord }) {
  const { settings, saving, message, error, save } = useOpsSettings(initial);
  const [tab, setTab] = useState<"assignment" | "dvic">("assignment");
  const [vans, setVans] = useState(settings.vans);
  const defaultParts = secondsToMinSec(vans.dvicMinSecondsDefault);

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Vans"
        description="Van assignment when importing routes, and DVIC timing thresholds on the dispatch board."
      />

      <SettingsTabs
        active={tab}
        onChange={(id) => setTab(id as "assignment" | "dvic")}
        tabs={[
          { id: "assignment", label: "Van assignment" },
          { id: "dvic", label: "DVIC times" },
        ]}
      />

      {tab === "assignment" ? (
        <SettingsCard
          title="Auto-assignment"
          description="Controls how dispatch Import Routes proposes vans."
          footer={
            <SettingsSaveRow
              saving={saving}
              message={message}
              error={error}
              label="Save policy"
              onSave={() => save({ vans }, "Van policy saved.")}
            />
          }
        >
          <h3 className="text-sm font-semibold text-navy">Auto-assignment</h3>
          <div className="mt-3 space-y-3">
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={vans.autoProposeOnImport}
                onChange={(e) =>
                  setVans({ ...vans, autoProposeOnImport: e.target.checked })
                }
              />
              Automatically propose vans when importing routes
            </label>
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={vans.excludeGrounded}
                onChange={(e) => setVans({ ...vans, excludeGrounded: e.target.checked })}
              />
              Exclude grounded vans from assignment and dropdowns
            </label>
          </div>

          <h3 className="mt-8 text-sm font-semibold text-navy">Route service type → vehicle class</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Maps Amazon delivery service type substrings to a required class (first match wins).
          </p>
          <div className="mt-3 space-y-2">
            {vans.routeServiceTypeRules.slice(0, 6).map((rule) => (
              <div key={rule.id} className="flex flex-wrap items-center gap-2 text-sm">
                <SettingsInput
                  className="max-w-[200px]"
                  value={rule.match}
                  onChange={(e) =>
                    setVans({
                      ...vans,
                      routeServiceTypeRules: vans.routeServiceTypeRules.map((r) =>
                        r.id === rule.id ? { ...r, match: e.target.value } : r
                      ),
                    })
                  }
                />
                <span className="text-muted-foreground">→</span>
                <SettingsSelect
                  className="max-w-[160px]"
                  value={rule.vehicleClass}
                  onChange={(e) =>
                    setVans({
                      ...vans,
                      routeServiceTypeRules: vans.routeServiceTypeRules.map((r) =>
                        r.id === rule.id ? { ...r, vehicleClass: e.target.value } : r
                      ),
                    })
                  }
                >
                  {VEHICLE_CLASSES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </SettingsSelect>
              </div>
            ))}
          </div>

          <h3 className="mt-8 text-sm font-semibold text-navy">Affinity learning (optional)</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            When on, drivers tend to get vans they have recently been assigned. Off by default.
          </p>
          <label className="mt-3 flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={vans.affinityLearning.enabled}
              onChange={(e) =>
                setVans({
                  ...vans,
                  affinityLearning: { ...vans.affinityLearning, enabled: e.target.checked },
                })
              }
            />
            Enable affinity learning
          </label>
        </SettingsCard>
      ) : (
        <SettingsCard
          title="DVIC minimum duration"
          description="On the dispatch board, inspections longer than this show green; at or under shows red as a possible rushed inspection."
          footer={
            <SettingsSaveRow
              saving={saving}
              message={message}
              error={error}
              onSave={() => save({ vans }, "DVIC times saved.")}
            />
          }
        >
          <SettingsField label="Default (all van types not listed below)">
            <div className="flex items-center gap-2">
              <SettingsInput
                type="number"
                min={0}
                className="w-20"
                value={defaultParts.minutes}
                onChange={(e) => {
                  const minutes = Number(e.target.value) || 0;
                  setVans({
                    ...vans,
                    dvicMinSecondsDefault: minutes * 60 + defaultParts.seconds,
                  });
                }}
              />
              <span className="text-sm text-muted-foreground">m</span>
              <SettingsInput
                type="number"
                min={0}
                max={59}
                className="w-20"
                value={defaultParts.seconds}
                onChange={(e) => {
                  const seconds = Number(e.target.value) || 0;
                  setVans({
                    ...vans,
                    dvicMinSecondsDefault: defaultParts.minutes * 60 + seconds,
                  });
                }}
              />
              <span className="text-sm text-muted-foreground">s</span>
            </div>
          </SettingsField>

          <h3 className="mt-6 text-sm font-semibold text-navy">By van type</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Overrides use the same min/max display on Load Out when fleet classes are synced.
          </p>
          <div className="mt-3 space-y-3">
            {["Extra Large", "Large", "Standard"].map((vehicleClass) => {
              const seconds =
                vans.dvicMinSecondsByClass[vehicleClass] ?? vans.dvicMinSecondsDefault;
              const parts = secondsToMinSec(seconds);
              return (
                <div key={vehicleClass} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="w-28 font-medium text-navy">{vehicleClass}</span>
                  <SettingsInput
                    type="number"
                    min={0}
                    className="w-16"
                    value={parts.minutes}
                    onChange={(e) => {
                      const minutes = Number(e.target.value) || 0;
                      setVans({
                        ...vans,
                        dvicMinSecondsByClass: {
                          ...vans.dvicMinSecondsByClass,
                          [vehicleClass]: minutes * 60 + parts.seconds,
                        },
                      });
                    }}
                  />
                  <span>m</span>
                  <SettingsInput
                    type="number"
                    min={0}
                    max={59}
                    className="w-16"
                    value={parts.seconds}
                    onChange={(e) => {
                      const sec = Number(e.target.value) || 0;
                      setVans({
                        ...vans,
                        dvicMinSecondsByClass: {
                          ...vans.dvicMinSecondsByClass,
                          [vehicleClass]: parts.minutes * 60 + sec,
                        },
                      });
                    }}
                  />
                  <span>s</span>
                </div>
              );
            })}
          </div>
        </SettingsCard>
      )}
    </div>
  );
}