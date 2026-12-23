"use client";

import { useState } from "react";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import {
  SettingsCard,
  SettingsField,
  SettingsInput,
  SettingsPageHeader,
  SettingsSaveRow,
} from "@/components/settings/shell/settings-ui";
import type { OpsSettingsRecord } from "@/lib/ops-settings/types";

export function IncidentsSettingsPanel({ initial }: { initial: OpsSettingsRecord }) {
  const { settings, saving, message, error, save } = useOpsSettings(initial);
  const [requireSameDay, setRequireSameDay] = useState(settings.incidents.requireSameDay);
  const [formExpiresHours, setFormExpiresHours] = useState(
    settings.incidents.formExpiresHours
  );

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Incident reporting"
        description="Control when drivers can file incident reports from the mobile app."
      />

      <SettingsCard>
        <div className="space-y-6">
          <label className="flex cursor-pointer gap-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-border"
              checked={requireSameDay}
              onChange={(e) => setRequireSameDay(e.target.checked)}
            />
            <span>
              <span className="block text-sm font-medium text-navy">
                Require same-day incident reports
              </span>
              <span className="mt-1 block text-sm text-muted-foreground">
                Drivers can only report on a scheduled day, for that day. For an earlier incident
                they contact a manager, who can send a form for that date from the Incidents page.
              </span>
            </span>
          </label>

          <SettingsField
            label="Sent form expires after (hours)"
            hint="How long a driver has to fill in a form a manager sent. 1 to 720 hours."
          >
            <SettingsInput
              type="number"
              min={1}
              max={720}
              value={formExpiresHours}
              onChange={(e) => setFormExpiresHours(Number(e.target.value) || 72)}
            />
          </SettingsField>

          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            onSave={() =>
              save(
                {
                  incidents: { requireSameDay, formExpiresHours },
                },
                "Incident rules saved."
              )
            }
          />
        </div>
      </SettingsCard>
    </div>
  );
}