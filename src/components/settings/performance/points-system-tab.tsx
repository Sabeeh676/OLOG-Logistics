"use client";

import { useState } from "react";
import {
  SettingsCard,
  SettingsField,
  SettingsInput,
  SettingsSaveRow,
  SettingsTabs,
} from "@/components/settings/shell/settings-ui";
import type {
  PerformanceCoachingSettings,
  PointsAttendanceSettings,
  PointsSystemSettings,
  PointsTierBasedSettings,
} from "@/lib/ops-settings/types";

const CATEGORY_TABS = [
  { id: "attendance", label: "Attendance" },
  { id: "safety", label: "Safety" },
  { id: "quality", label: "Quality" },
] as const;

type CategoryId = (typeof CATEGORY_TABS)[number]["id"];

function parseOptionalNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function numberInputValue(value: number | null): string {
  return value === null ? "" : String(value);
}

export function PointsSystemTab({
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
  onSave: (
    payload: PerformanceCoachingSettings,
    successMessage: string
  ) => void | Promise<unknown>;
}) {
  const [category, setCategory] = useState<CategoryId>("attendance");
  const points = coaching.pointsSystem;

  function replacePoints(next: PointsSystemSettings) {
    setCoaching({ ...coaching, pointsSystem: next });
  }

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted-foreground">
        Set how violations convert to points for each system. Attendance scores each event by
        reason; Safety and Quality score each week by the driver&apos;s tier. Drivers past a
        termination threshold appear on the Performance → Points tab.
      </p>

      <SettingsTabs
        tabs={[...CATEGORY_TABS]}
        active={category}
        onChange={(id) => setCategory(id as CategoryId)}
      />

      {category === "attendance" ? (
        <AttendancePointsForm
          section={points.attendance}
          saving={saving}
          message={message}
          error={error}
          onChange={(attendance) => replacePoints({ ...points, attendance })}
          onSave={() => onSave(coaching, "Attendance points saved.")}
        />
      ) : category === "safety" ? (
        <TierPointsForm
          title="Safety"
          description="Points per week based on the driver's safety tier (e.g. Netradyne)."
          section={points.safety}
          saving={saving}
          message={message}
          error={error}
          onChange={(safety) => replacePoints({ ...points, safety })}
          onSave={() => onSave(coaching, "Safety points saved.")}
        />
      ) : (
        <TierPointsForm
          title="Quality"
          description="Points per week based on the driver's quality / scorecard tier."
          section={points.quality}
          saving={saving}
          message={message}
          error={error}
          onChange={(quality) => replacePoints({ ...points, quality })}
          onSave={() => onSave(coaching, "Quality points saved.")}
        />
      )}
    </div>
  );
}

function AttendancePointsForm({
  section,
  saving,
  message,
  error,
  onChange,
  onSave,
}: {
  section: PointsAttendanceSettings;
  saving: boolean;
  message: string;
  error: string;
  onChange: (next: PointsAttendanceSettings) => void;
  onSave: () => void;
}) {
  const reasons: Array<{
    key: keyof PointsAttendanceSettings["reasonPoints"];
    label: string;
  }> = [
    { key: "callOffWithoutNotice", label: "Call off without notice" },
    { key: "callOffWithNotice", label: "Call off with notice" },
    { key: "noCallNoShow", label: "No call no show" },
    { key: "late", label: "Late" },
  ];

  return (
    <SettingsCard>
      <label className="mb-6 flex cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={section.enabled}
          onChange={(e) => onChange({ ...section, enabled: e.target.checked })}
        />
        <span className="text-sm font-medium text-navy">Enabled</span>
      </label>

      <p className="mb-3 text-sm font-semibold text-navy">Points per attendance reason</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {reasons.map((reason) => (
          <SettingsField key={reason.key} label={reason.label}>
            <SettingsInput
              type="number"
              min={0}
              step={1}
              value={numberInputValue(section.reasonPoints[reason.key])}
              onChange={(e) =>
                onChange({
                  ...section,
                  reasonPoints: {
                    ...section.reasonPoints,
                    [reason.key]: parseOptionalNumber(e.target.value),
                  },
                })
              }
            />
          </SettingsField>
        ))}
      </div>

      <ThresholdFields
        thresholds={section.thresholds}
        onChange={(thresholds) => onChange({ ...section, thresholds })}
      />

      <div className="mt-6">
        <SettingsSaveRow saving={saving} message={message} error={error} onSave={onSave} />
      </div>
    </SettingsCard>
  );
}

function TierPointsForm({
  title,
  description,
  section,
  saving,
  message,
  error,
  onChange,
  onSave,
}: {
  title: string;
  description: string;
  section: PointsTierBasedSettings;
  saving: boolean;
  message: string;
  error: string;
  onChange: (next: PointsTierBasedSettings) => void;
  onSave: () => void;
}) {
  const tiers: Array<{ key: keyof PointsTierBasedSettings["tierPoints"]; label: string }> = [
    { key: "platinum", label: "Platinum" },
    { key: "gold", label: "Gold" },
    { key: "silver", label: "Silver" },
    { key: "bronze", label: "Bronze" },
  ];

  return (
    <SettingsCard title={title} description={description}>
      <label className="mb-6 flex cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={section.enabled}
          onChange={(e) => onChange({ ...section, enabled: e.target.checked })}
        />
        <span className="text-sm font-medium text-navy">Enabled</span>
      </label>

      <p className="mb-3 text-sm font-semibold text-navy">Points per weekly tier</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {tiers.map((tier) => (
          <SettingsField key={tier.key} label={tier.label}>
            <SettingsInput
              type="number"
              min={0}
              step={1}
              value={numberInputValue(section.tierPoints[tier.key])}
              onChange={(e) =>
                onChange({
                  ...section,
                  tierPoints: {
                    ...section.tierPoints,
                    [tier.key]: parseOptionalNumber(e.target.value),
                  },
                })
              }
            />
          </SettingsField>
        ))}
      </div>

      <ThresholdFields
        thresholds={section.thresholds}
        onChange={(thresholds) => onChange({ ...section, thresholds })}
      />

      <div className="mt-6">
        <SettingsSaveRow saving={saving} message={message} error={error} onSave={onSave} />
      </div>
    </SettingsCard>
  );
}

function ThresholdFields({
  thresholds,
  onChange,
}: {
  thresholds: PointsAttendanceSettings["thresholds"];
  onChange: (next: PointsAttendanceSettings["thresholds"]) => void;
}) {
  return (
    <div className="mt-8 grid gap-4 border-t border-border pt-6 sm:grid-cols-3">
      <SettingsField label="Rolling window (days)">
        <SettingsInput
          type="number"
          min={1}
          value={thresholds.rollingWindowDays}
          onChange={(e) =>
            onChange({
              ...thresholds,
              rollingWindowDays: Number(e.target.value) || 90,
            })
          }
        />
      </SettingsField>
      <SettingsField label="At-risk at">
        <SettingsInput
          type="number"
          min={0}
          value={numberInputValue(thresholds.atRiskAt)}
          onChange={(e) =>
            onChange({
              ...thresholds,
              atRiskAt: parseOptionalNumber(e.target.value),
            })
          }
        />
      </SettingsField>
      <SettingsField label="Termination at">
        <SettingsInput
          type="number"
          min={0}
          value={numberInputValue(thresholds.terminationAt)}
          onChange={(e) =>
            onChange({
              ...thresholds,
              terminationAt: parseOptionalNumber(e.target.value),
            })
          }
        />
      </SettingsField>
    </div>
  );
}