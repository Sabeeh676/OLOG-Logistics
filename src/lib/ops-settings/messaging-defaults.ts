import type { MessagingSettings } from "@/lib/ops-settings/types";

export function createDefaultMessaging(): MessagingSettings {
  return {
    driversCanMessageAnyone: false,
  };
}