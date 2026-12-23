/** Defaults mirrored from DriveIQ importer (schedules + pacing). */

export const SCHEDULE = {
  TICK_MINUTES: 15,
  MAX_TIMES: 6,
  DEFAULT_TIMES: ["06:00"],
};

export const PACING_DEFAULTS = {
  MAX_REST_MS: 25000,
  DVIC: { BURST_MS: [2000, 3000], REST_MS: [3000, 4800], GAP_MS: [150, 400], ENABLED: true },
  DEMAND: { BURST_MS: [2000, 3000], REST_MS: [3000, 4800], GAP_MS: [400, 1200], ENABLED: true },
  PACKAGES: { BURST_MS: [2000, 3000], REST_MS: [3000, 4800], GAP_MS: [400, 1200], ENABLED: true },
  PERF_DAILY: { BURST_MS: [2000, 3000], REST_MS: [3000, 4800], GAP_MS: [400, 1200], ENABLED: true },
  PERF: { ENABLED: false },
};

export const DVIC_ESTIMATE_VANS = 139;
export const DVIC_PER_ITEM_MS = 500;
export const DEMAND_ESTIMATE_STATIONS = 5;
export const DEMAND_PER_ITEM_MS = 800;
export const PACKAGES_ESTIMATE_ROUTES = 59;
export const PACKAGES_PER_ITEM_MS = 3500;

export function defaultScheduleRecord() {
  return {
    enabled: false,
    times: SCHEDULE.DEFAULT_TIMES.slice(),
    days: [1, 2, 3, 4, 5],
    stationCode: "",
    lastSuccessAt: null,
    lastAttemptAt: null,
    consecutiveFailures: 0,
  };
}