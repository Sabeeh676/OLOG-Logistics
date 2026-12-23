import { defaultScheduleRecord } from "./extension-config.js";
import { jobEnabled } from "./plugin-config.js";

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const MORNING_TIMES = ["06:00"];

/** Mirror DriveIQ importer auto-sync rows when OLOG Daily sync is on. */
export async function applyImporterSchedulesFromConfig(config) {
  if (!config?.dailySync?.enabled) return;
  const stored = await chrome.storage.local.get([
    "fleetSchedule",
    "demandSchedule",
    "perfDailySchedule",
    "importerSchedulesLocked",
  ]);
  if (stored.importerSchedulesLocked) return;

  const base = { enabled: true, times: MORNING_TIMES.slice(), days: ALL_DAYS.slice() };
  const updates = {};

  if (jobEnabled(config, "fleet_roster")) {
    updates.fleetSchedule = {
      ...defaultScheduleRecord(),
      ...(stored.fleetSchedule || {}),
      ...base,
    };
  }
  if (jobEnabled(config, "demand")) {
    updates.demandSchedule = {
      ...defaultScheduleRecord(),
      ...(stored.demandSchedule || {}),
      ...base,
    };
  }
  if (jobEnabled(config, "daily_performance")) {
    updates.perfDailySchedule = {
      ...defaultScheduleRecord(),
      ...(stored.perfDailySchedule || {}),
      ...base,
    };
  }

  if (Object.keys(updates).length > 0) {
    await chrome.storage.local.set(updates);
  }
}