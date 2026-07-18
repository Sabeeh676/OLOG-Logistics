/** Shared hours limits for scheduling (safe for client + server). */

export const ROLLING_7_DAY_MAX_HOURS = 60;
export const PAYDAY_WEEK_OT_THRESHOLD_HOURS = 40;
export const PAYDAY_WEEK_MAX_DAYS_BEFORE_ACK = 4;

export const PAYDAY_WEEK_OT_THRESHOLD_MINUTES = PAYDAY_WEEK_OT_THRESHOLD_HOURS * 60;
export const ROLLING_7_DAY_MAX_MINUTES = ROLLING_7_DAY_MAX_HOURS * 60;
