"use client";

import { useEffect, useMemo, useState } from "react";
import {
  SettingsCard,
  SettingsInput,
  SettingsSaveRow,
} from "@/components/settings/shell/settings-ui";
import {
  SEVERITY_COLOR_OPTIONS,
  severityBadgeClass,
} from "@/lib/ops-settings/severity-levels-defaults";
import type {
  CoachingSeverityColorId,
  CoachingSeverityLevelRecord,
  PerformanceCoachingSettings,
} from "@/lib/ops-settings/types";
import { cn } from "@/lib/utils";

export function SeverityLevelsTab({
  coaching,
  setCoaching,
  saving,
  message,
  error,
  onSave,
}: {
  coaching: PerformanceCoachingSettings;
  setCoaching: (next: PerformanceCoachingSettings) => void;
  saving: boolean;
  message: string;
  error: string;
  onSave: (payload: PerformanceCoachingSettings, successMessage: string) => void;
}) {
  const activeLevels = useMemo(
    () => coaching.severityLevels.filter((row) => !row.archived),
    [coaching.severityLevels]
  );
  const [baseline, setBaseline] = useState(() =>
    JSON.stringify(coaching.severityLevels)
  );

  useEffect(() => {
    setBaseline(JSON.stringify(coaching.severityLevels));
  }, [coaching.tenantId]);

  function replaceLevels(levels: CoachingSeverityLevelRecord[]) {
    setCoaching({ ...coaching, severityLevels: levels });
  }

  function patchLevel(id: string, patch: Partial<CoachingSeverityLevelRecord>) {
    replaceLevels(
      coaching.severityLevels.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  }

  function moveLevel(index: number, direction: -1 | 1) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= activeLevels.length) return;
    const ordered = [...activeLevels];
    const [item] = ordered.splice(index, 1);
    ordered.splice(nextIndex, 0, item);
    const archived = coaching.severityLevels.filter((row) => row.archived);
    replaceLevels([...ordered, ...archived]);
  }

  function addLevel() {
    const id = crypto.randomUUID();
    replaceLevels([
      ...activeLevels,
      {
        id,
        label: "New level",
        colorId: "slate",
        builtIn: false,
        archived: false,
      },
      ...coaching.severityLevels.filter((row) => row.archived),
    ]);
  }

  function discard() {
    try {
      const restored = JSON.parse(baseline) as CoachingSeverityLevelRecord[];
      replaceLevels(restored);
    } catch {
      /* keep current */
    }
  }

  function saveLevels() {
    const next = { ...coaching };
    onSave(next, "Severity levels saved.").then?.(() => {
      setBaseline(JSON.stringify(next.severityLevels));
    });
    setBaseline(JSON.stringify(coaching.severityLevels));
  }

  return (
    <SettingsCard
      title="Severity levels"
      description="The levels a coaching can be filed at, in order of severity. Drivers see these names. Renaming a level renames it on every coaching already filed at it."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            className="text-sm font-medium text-sky-700 hover:underline"
            onClick={addLevel}
          >
            + Add level
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-muted/40"
              onClick={discard}
            >
              Discard
            </button>
            <SettingsSaveRow
              saving={saving}
              message={message}
              error={error}
              label="Save levels"
              onSave={saveLevels}
            />
          </div>
        </div>
      }
    >
      <ul className="space-y-3">
        {activeLevels.map((row, index) => (
          <li
            key={row.id}
            className="rounded-xl border border-border bg-muted/10 px-4 py-4"
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-navy shadow-sm">
                {index + 1}
              </span>
              <SettingsInput
                className="min-w-[200px] flex-1"
                value={row.label}
                onChange={(e) => patchLevel(row.id, { label: e.target.value })}
              />
              <span
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-semibold",
                  severityBadgeClass(row.colorId)
                )}
              >
                {row.label || "Level"}
              </span>
              {row.builtIn ? (
                <span className="text-xs text-muted-foreground">built-in</span>
              ) : null}
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  disabled={index === 0}
                  className="rounded border border-border bg-white px-2 py-1 text-xs disabled:opacity-40"
                  onClick={() => moveLevel(index, -1)}
                  aria-label="Move up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={index === activeLevels.length - 1}
                  className="rounded border border-border bg-white px-2 py-1 text-xs disabled:opacity-40"
                  onClick={() => moveLevel(index, 1)}
                  aria-label="Move down"
                >
                  ↓
                </button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 pl-11">
              {SEVERITY_COLOR_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  title={option.id}
                  className={cn(
                    "h-6 w-6 rounded-full ring-offset-2",
                    option.dotClass,
                    row.colorId === option.id && "ring-2 ring-navy"
                  )}
                  onClick={() =>
                    patchLevel(row.id, { colorId: option.id as CoachingSeverityColorId })
                  }
                />
              ))}
            </div>
          </li>
        ))}
      </ul>
    </SettingsCard>
  );
}