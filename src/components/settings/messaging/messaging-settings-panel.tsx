"use client";

import { useState } from "react";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import {
  SettingsCard,
  SettingsPageHeader,
  SettingsSaveRow,
} from "@/components/settings/shell/settings-ui";
import type { MessagingSettings, OpsSettingsRecord } from "@/lib/ops-settings/types";

function DriverMessagingExplainer({ driversCanMessageAnyone }: { driversCanMessageAnyone: boolean }) {
  if (driversCanMessageAnyone) {
    return (
      <div className="rounded-lg border border-border bg-muted/40 px-5 py-4 text-sm leading-relaxed text-navy">
        <p className="font-semibold">This is currently on, which means</p>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">
          <li>
            A driver can message any active teammate — including other drivers — in direct
            messages and group chats.
          </li>
          <li>
            Nothing changes for management: you can still message anyone, including groups full
            of drivers.
          </li>
        </ul>
        <p className="mt-4 text-muted-foreground">
          Turning it off limits drivers to management roles only. Existing conversations are kept;
          drivers just cannot send new messages in threads that are not allowed.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-muted/40 px-5 py-4 text-sm leading-relaxed text-navy">
      <p className="font-semibold">This is currently off, which means</p>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">
        <li>
          A driver can message owners, managers, dispatch, fleet managers, performance managers
          and HR managers.
        </li>
        <li>
          A driver cannot message another driver — not in a direct message, and not in a group
          that has another driver in it.
        </li>
        <li>
          Conversations that already exist are <strong className="font-semibold text-navy">not</strong>{" "}
          deleted. Drivers keep reading their full history; they just cannot send anything new
          there.
        </li>
        <li>
          Nothing changes for management: you can still message anyone, including groups full of
          drivers.
        </li>
      </ul>
      <p className="mt-4 text-muted-foreground">
        Turning it back on restores every conversation immediately — no messages are lost either
        way.
      </p>
    </div>
  );
}

export function MessagingSettingsPanel({ initial }: { initial: OpsSettingsRecord }) {
  const { saving, message, error, save } = useOpsSettings(initial);
  const [messaging, setMessaging] = useState<MessagingSettings>(initial.messaging);

  function persist(snapshot: MessagingSettings) {
    return save({ messaging: snapshot }, "Driver messaging preferences saved.").then((updated) => {
      if (updated) setMessaging(updated.messaging);
    });
  }

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Driver messaging"
        description="Controls who drivers are allowed to send messages to in the mobile app. Management can always message anyone."
      />

      <SettingsCard>
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-border text-violet-600 focus:ring-violet-600"
            checked={messaging.driversCanMessageAnyone}
            onChange={(e) =>
              setMessaging({ ...messaging, driversCanMessageAnyone: e.target.checked })
            }
          />
          <span className="text-sm font-semibold text-navy">Drivers can message anyone</span>
        </label>

        <div className="mt-5">
          <DriverMessagingExplainer driversCanMessageAnyone={messaging.driversCanMessageAnyone} />
        </div>

        <div className="mt-6">
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            label="Save preferences"
            onSave={() => persist(messaging)}
          />
        </div>
      </SettingsCard>
    </div>
  );
}