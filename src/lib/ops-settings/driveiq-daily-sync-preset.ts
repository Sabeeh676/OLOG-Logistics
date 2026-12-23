/**
 * Company default Daily Sync from DriveIQ screenshots (OLOG / Bath WNY2, Dec 2026).
 * Master switch off matches their tenant until they turn on automation.
 */
export const DRIVEIQ_FEED_SPANS = {
  capacity_plan: 4,
  weekly_roster: 4,
  safety_da_daily: 7,
  fleet_payment: 5,
} as const;

/** Station-local times for Amazon reports row (DriveIQ: 1:30 PM). */
export const DRIVEIQ_REPORT_TIMES = ["13:30"];

const DRIVEIQ_JOBS_OFF = new Set([
  "itineraries",
  "extra_routes",
  "meal_breaks",
  "weekly_performance",
  "invoice_recon",
  "fleet_monthly_invoices",
]);

/** Per-row timing from DriveIQ Company → Daily Sync screenshots (WNY2). */
export const DRIVEIQ_JOB_SCHEDULES = {
  fleet_roster: { when: "first_sync" as const, retries: 3 },
  demand: { when: "first_sync" as const, retries: 3 },
  daily_performance: { when: "first_sync" as const, retries: 3 },
  dispatch_routes: { when: "first_sync" as const, retries: 3 },
  dvic_pretrip: {
    when: "after_wave_start" as const,
    offsetMinutes: 30,
    extraDvicPass: false,
    retries: 3,
  },
  dvic_posttrip: { when: "after_wave_end" as const, offsetMinutes: 30, retries: 3 },
  itineraries: {
    when: "after_last_wave_end" as const,
    offsetMinutes: 60,
    saveMode: "ask" as const,
    retries: 3,
  },
  extra_routes: {
    when: "set_times" as const,
    times: ["12:00", "14:00", "16:00"],
    retries: 2,
  },
  meal_breaks: { when: "after_end_of_day" as const, offsetMinutes: 0, retries: 2 },
  capacity_plan: { when: "first_sync" as const, retries: 3 },
  weekly_roster: { when: "first_sync" as const, retries: 3 },
  daily_safety: { when: "first_sync" as const, retries: 3 },
  fleet_payment: { when: "first_sync" as const, retries: 3 },
};

export function createDriveIqCompanyEnabledSyncJobs(
  catalogIds: string[]
): Record<string, boolean> {
  const jobs: Record<string, boolean> = {};
  for (const id of catalogIds) {
    jobs[id] = !DRIVEIQ_JOBS_OFF.has(id);
  }
  return jobs;
}

export const DRIVEIQ_DAILY_SYNC_SHELL = {
  enabled: false,
  startMode: "first_sync" as const,
  notBeforeTime: "05:00",
  feedSpans: { ...DRIVEIQ_FEED_SPANS },
  reportTimes: [...DRIVEIQ_REPORT_TIMES],
  jobSchedules: { ...DRIVEIQ_JOB_SCHEDULES },
};