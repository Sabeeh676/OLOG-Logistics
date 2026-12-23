import { unwrap } from "./sync.js";

const CACHE_MS = 5 * 60 * 1000;
const FALLBACK_TIMEZONE = "America/New_York";
const TIMEZONE_PLACEHOLDERS = new Set(["company_default", "use_company_default", "default"]);

function isValidIanaTimeZone(timeZone) {
  try {
    Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function resolveCompanyTimezone(companyTimezone) {
  const raw = String(companyTimezone ?? "").trim();
  if (!raw || TIMEZONE_PLACEHOLDERS.has(raw.toLowerCase())) {
    return FALLBACK_TIMEZONE;
  }
  return isValidIanaTimeZone(raw) ? raw : FALLBACK_TIMEZONE;
}

export function resolveStationTimezone(stationTimezone, companyTimezone) {
  const company = resolveCompanyTimezone(companyTimezone);
  const raw = String(stationTimezone ?? "").trim().toLowerCase();
  if (!raw || TIMEZONE_PLACEHOLDERS.has(raw)) {
    return company;
  }
  const original = String(stationTimezone).trim();
  return isValidIanaTimeZone(original) ? original : company;
}

export async function fetchPluginConfig(stored) {
  const response = await fetch(`${stored.apiUrl}/api/v1/plugin/config`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${stored.token}`,
      "x-tenant-id": stored.tenantId,
    },
  });
  if (!response.ok) {
    const body = unwrap(await response.json().catch(() => ({})));
    throw new Error(body.error || body.message || "Could not load OLOG company settings.");
  }
  const config = unwrap(await response.json());
  await chrome.storage.local.set({
    ologPluginConfig: config,
    ologPluginConfigFetchedAt: Date.now(),
  });
  const { applyImporterSchedulesFromConfig } = await import("./plugin-sync-schedules.js");
  await applyImporterSchedulesFromConfig(config);
  return config;
}

export async function getPluginConfig(stored, options = {}) {
  const cached = await chrome.storage.local.get(["ologPluginConfig", "ologPluginConfigFetchedAt"]);
  const age = Date.now() - Number(cached.ologPluginConfigFetchedAt || 0);
  if (!options.refresh && cached.ologPluginConfig && age < CACHE_MS) {
    return cached.ologPluginConfig;
  }
  try {
    return await fetchPluginConfig(stored);
  } catch {
    return cached.ologPluginConfig || null;
  }
}

export function stationForCode(config, code) {
  const stations = Array.isArray(config?.stations) ? config.stations : [];
  const wanted = String(code || config?.defaultStationCode || "").trim().toUpperCase();
  const found =
    stations.find((row) => String(row.code || "").trim().toUpperCase() === wanted) || stations[0];
  return (
    found || {
      code: wanted || "WNY2",
      name: "Station",
      timezone: config?.companyTimezone || "America/New_York",
    }
  );
}

export function calendarDay(timeZone, date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone || "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Parse `<input type="week">` value `2026-W51` → { year, weekNo, label }. */
export function parseWeekInput(value) {
  const match = String(value || "").match(/^(20\d{2})-W(\d{1,2})$/i);
  if (!match) return null;
  return {
    year: Number(match[1]),
    weekNo: Number(match[2]),
    label: `Week ${Number(match[2])}`,
  };
}

export function currentWeekInput(timeZone) {
  const now = new Date();
  const day = calendarDay(timeZone, now);
  const [y, m, d] = day.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const week = isoWeekParts(utc);
  const weekNo = String(week.weekNo).padStart(2, "0");
  return `${week.year}-W${weekNo}`;
}

function isoWeekParts(date) {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const year = target.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const weekNo = Math.ceil(((target - yearStart) / 86400000 + 1) / 7);
  return { year, weekNo };
}

export const REPORT_SYNC_JOB_IDS = [
  "report_dvic_file",
  "report_escalations",
  "report_netradyne",
  "report_lap_belt",
  "report_fleet_execution",
  "report_fleet_condition",
  "report_controllable_vans",
  "report_engine_off",
];

export function jobEnabled(config, jobId) {
  if (!jobId) return true;
  const jobs = config?.enabledSyncJobs;
  if (!jobs || typeof jobs !== "object") return true;
  return jobs[jobId] !== false;
}

export function anyAmazonReportJobEnabled(config) {
  return REPORT_SYNC_JOB_IDS.some((id) => jobEnabled(config, id));
}

export function localTimeHHMM(timeZone, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timeZone || "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === "hour")?.value || "00";
  const minute = parts.find((p) => p.type === "minute")?.value || "00";
  return `${hour}:${minute}`;
}

/** True during the 15-minute alarm window on a configured report time (station clock). */
export function isReportSyncDue(config, date = new Date()) {
  const times = Array.isArray(config?.dailySync?.reportTimes)
    ? config.dailySync.reportTimes
    : ["13:30"];
  const tz = config?.companyTimezone || "America/New_York";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value || 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value || 0);
  const nowMins = hour * 60 + minute;
  for (const raw of times) {
    const t = String(raw || "").slice(0, 5);
    const [h, m] = t.split(":").map((v) => Number(v));
    if (!Number.isFinite(h) || !Number.isFinite(m)) continue;
    const target = h * 60 + m;
    if (nowMins >= target && nowMins < target + 15) return true;
  }
  return false;
}

export function shouldRunScheduledSync(config) {
  if (!config?.dailySync?.enabled) return false;
  if (config.dailySync.startMode === "first_sync") return false;
  if (config.dailySync.startMode === "auto_manager") {
    const tz = config.companyTimezone || "America/New_York";
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const hour = parts.find((p) => p.type === "hour")?.value || "00";
    const minute = parts.find((p) => p.type === "minute")?.value || "00";
    const now = `${hour}:${minute}`;
    const notBefore = String(config.dailySync.notBeforeTime || "05:00").slice(0, 5);
    return now >= notBefore;
  }
  return true;
}

export function buildImportContext(config, partial = {}) {
  const station = stationForCode(config, partial.stationCode);
  const week = partial.performanceWeekLabel
    ? { label: partial.performanceWeekLabel }
    : partial.weekInput
      ? parseWeekInput(partial.weekInput)
      : parseWeekInput(currentWeekInput(station.timezone));

  return {
    stationCode: station.code,
    stationTimezone: station.timezone,
    dspCode: String(config?.amazon?.dspCode || "").trim(),
    companyId: String(config?.amazon?.companyId || "").trim(),
    importDay: partial.importDay || calendarDay(station.timezone),
    performanceWeekLabel: week?.label || null,
    performanceWeekYear: week?.year || null,
    performanceWeekNo: week?.weekNo || null,
  };
}

export async function pushImportContext(tabId, context) {
  await chrome.storage.local.set({ ologImportContext: context });
  if (!tabId) return;
  try {
    await chrome.tabs.sendMessage(tabId, { type: "OLOG_SET_IMPORT_CONTEXT", context });
  } catch {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] }).catch(() => null);
    await chrome.tabs.sendMessage(tabId, { type: "OLOG_SET_IMPORT_CONTEXT", context }).catch(() => null);
  }
}