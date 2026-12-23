"use client";

import { useState } from "react";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import { SettingsPageHeader, SettingsSaveRow } from "@/components/settings/shell/settings-ui";
import {
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_EVENT_LABELS,
  NOTIFICATION_EVENT_ORDER,
} from "@/lib/ops-settings/notifications-defaults";
import type {
  NotificationChannel,
  NotificationEventId,
  NotificationsSettings,
  OpsSettingsRecord,
} from "@/lib/ops-settings/types";

export function NotificationsSettingsPanel({ initial }: { initial: OpsSettingsRecord }) {
  const { saving, message, error, save } = useOpsSettings(initial);
  const [notifications, setNotifications] = useState<NotificationsSettings>(initial.notifications);

  function persist(snapshot: NotificationsSettings) {
    return save({ notifications: snapshot }, "Notification defaults saved.").then((updated) => {
      if (updated) setNotifications(updated.notifications);
    });
  }

  function setChannel(eventId: NotificationEventId, channel: NotificationChannel, checked: boolean) {
    setNotifications((prev) => ({
      events: {
        ...prev.events,
        [eventId]: {
          ...prev.events[eventId],
          [channel]: checked,
        },
      },
    }));
  }

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Notifications"
        description="Control the default delivery for web, email, mobile and acknowledgements."
      />

      <section className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th
                  scope="col"
                  className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Event
                </th>
                {NOTIFICATION_CHANNELS.map((channel) => (
                  <th
                    key={channel}
                    scope="col"
                    className="w-20 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    {NOTIFICATION_CHANNEL_LABELS[channel]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {NOTIFICATION_EVENT_ORDER.map((eventId) => {
                const delivery = notifications.events[eventId];
                return (
                  <tr key={eventId} className="border-b border-border last:border-0">
                    <th
                      scope="row"
                      className="px-5 py-3 text-left font-semibold text-navy"
                    >
                      {NOTIFICATION_EVENT_LABELS[eventId]}
                    </th>
                    {NOTIFICATION_CHANNELS.map((channel) => (
                      <td key={channel} className="px-3 py-3 text-center">
                        <label className="inline-flex cursor-pointer items-center justify-center">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-border text-violet-600 focus:ring-violet-600"
                            checked={delivery[channel]}
                            onChange={(e) => setChannel(eventId, channel, e.target.checked)}
                            aria-label={`${NOTIFICATION_EVENT_LABELS[eventId]} — ${NOTIFICATION_CHANNEL_LABELS[channel]}`}
                          />
                        </label>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="border-t border-border px-5 py-4">
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            label="Save defaults"
            onSave={() => persist(notifications)}
          />
        </div>
      </section>
    </div>
  );
}