"use client";

import { useMemo, useState } from "react";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import {
  SettingsCard,
  SettingsField,
  SettingsInput,
  SettingsPageHeader,
  SettingsSaveRow,
} from "@/components/settings/shell/settings-ui";
import type { OpsSettingsRecord, SchedulingRulesSettings } from "@/lib/ops-settings/types";
import { cn } from "@/lib/utils";

function RuleBadge({ variant }: { variant: "blocked" | "warn" | "always" }) {
  const text =
    variant === "blocked"
      ? "Blocked (no override)"
      : variant === "warn"
        ? "Warns — overridable with a reason"
        : "Always on";
  return (
    <span
      className={cn(
        "text-xs font-semibold uppercase tracking-wide",
        variant === "blocked" && "text-red-600",
        variant === "warn" && "text-amber-700",
        variant === "always" && "text-muted-foreground"
      )}
    >
      {text}
    </span>
  );
}

export function SchedulingRulesSettingsPanel({ initial }: { initial: OpsSettingsRecord }) {
  const { settings, saving, message, error, save } = useOpsSettings(initial);
  const [rules, setRules] = useState<SchedulingRulesSettings>(settings.schedulingRules);
  const [overrideFilter, setOverrideFilter] = useState("");

  const stationName = settings.stations[0]?.name ?? "This station";

  const filteredOverrides = useMemo(() => {
    const q = overrideFilter.trim().toLowerCase();
    if (!q) return rules.overrides;
    return rules.overrides.filter(
      (row) =>
        row.summary.toLowerCase().includes(q) || row.reason.toLowerCase().includes(q)
    );
  }, [rules.overrides, overrideFilter]);

  const persist = (next: SchedulingRulesSettings, label = "Scheduling rules saved.") =>
    save({ schedulingRules: next }, label).then((updated) => {
      if (updated) setRules(updated.schedulingRules);
    });

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title={`Scheduling rules · ${stationName}`}
        description="The four block rules reject a schedule at save time. Minimum rest only warns — a manager can schedule anyway with a reason (recorded below)."
      />

      <SettingsCard title="Double booking">
        <RuleBadge variant="always" />
        <p className="mt-2 text-sm text-muted-foreground">
          One person cannot be on two overlapping shifts.
        </p>
        <p className="mt-2">
          <RuleBadge variant="blocked" />
        </p>
      </SettingsCard>

      <SettingsCard title="Approved time off">
        <RuleBadge variant="always" />
        <p className="mt-2 text-sm text-muted-foreground">
          Shifts cannot be placed on approved time off.
        </p>
        <p className="mt-2">
          <RuleBadge variant="blocked" />
        </p>
      </SettingsCard>

      <SettingsCard title="Minimum rest between shifts">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-medium text-navy">
            <input
              type="checkbox"
              checked={rules.minRestEnabled}
              onChange={(e) => setRules({ ...rules, minRestEnabled: e.target.checked })}
            />
            Enabled
          </label>
          <RuleBadge variant="warn" />
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <SettingsField label="Min rest (hours)">
            <SettingsInput
              type="number"
              min={0}
              className="max-w-[100px]"
              disabled={!rules.minRestEnabled}
              value={rules.minRestHours}
              onChange={(e) =>
                setRules({ ...rules, minRestHours: Number(e.target.value) || 0 })
              }
            />
          </SettingsField>
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            onSave={() => persist(rules)}
          />
        </div>
      </SettingsCard>

      <SettingsCard title="Max consecutive days">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-medium text-navy">
            <input
              type="checkbox"
              checked={rules.maxConsecutiveDaysEnabled}
              onChange={(e) =>
                setRules({ ...rules, maxConsecutiveDaysEnabled: e.target.checked })
              }
            />
            Enabled
          </label>
          <RuleBadge variant="blocked" />
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <SettingsField label="Max days in a row">
            <SettingsInput
              type="number"
              min={1}
              className="max-w-[100px]"
              disabled={!rules.maxConsecutiveDaysEnabled}
              value={rules.maxConsecutiveDays}
              onChange={(e) =>
                setRules({ ...rules, maxConsecutiveDays: Number(e.target.value) || 1 })
              }
            />
          </SettingsField>
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            onSave={() => persist(rules)}
          />
        </div>
      </SettingsCard>

      <SettingsCard title="Max hours">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-medium text-navy">
            <input
              type="checkbox"
              checked={rules.maxHoursEnabled}
              onChange={(e) => setRules({ ...rules, maxHoursEnabled: e.target.checked })}
            />
            Enabled
          </label>
          <RuleBadge variant="blocked" />
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <SettingsField label="Max hours / day">
            <SettingsInput
              type="number"
              min={1}
              className="max-w-[100px]"
              disabled={!rules.maxHoursEnabled}
              value={rules.maxHoursPerDay}
              onChange={(e) =>
                setRules({ ...rules, maxHoursPerDay: Number(e.target.value) || 1 })
              }
            />
          </SettingsField>
          <SettingsField label="Max hours / week">
            <SettingsInput
              type="number"
              min={1}
              className="max-w-[100px]"
              disabled={!rules.maxHoursEnabled}
              value={rules.maxHoursPerWeek}
              onChange={(e) =>
                setRules({ ...rules, maxHoursPerWeek: Number(e.target.value) || 1 })
              }
            />
          </SettingsField>
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            onSave={() => persist(rules)}
          />
        </div>
      </SettingsCard>

      <SettingsCard title="Overrides">
        <SettingsField label="Filter overrides">
          <SettingsInput
            placeholder="Filter overrides…"
            value={overrideFilter}
            onChange={(e) => setOverrideFilter(e.target.value)}
          />
        </SettingsField>
        {filteredOverrides.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No overrides recorded.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border text-sm">
            {filteredOverrides.map((row) => (
              <li key={row.id} className="py-3">
                <p className="font-medium text-navy">{row.summary}</p>
                <p className="text-muted-foreground">{row.reason}</p>
                <p className="text-xs text-muted-foreground">{row.recordedAt}</p>
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>
    </div>
  );
}