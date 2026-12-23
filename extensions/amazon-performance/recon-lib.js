/** Pure helpers for Harmony WST + capacity filename matching (DriveIQ-aligned). */

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseDay(value) {
  if (typeof value !== "string" || !DAY.test(value)) return null;
  const parts = value.split("-").map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (date.getUTCMonth() !== parts[1] - 1 || date.getUTCDate() !== parts[2]) return null;
  return date;
}

export function isSunday(value) {
  const date = parseDay(value);
  return !!date && date.getUTCDay() === 0;
}

export function amazonWeekOf(sunday) {
  if (!isSunday(sunday)) return null;
  const date = parseDay(sunday);
  const thursday = new Date(date.getTime() + 4 * 86400000);
  const year = thursday.getUTCFullYear();
  const jan1 = Date.UTC(year, 0, 1);
  const week = 1 + Math.floor((thursday.getTime() - jan1) / 86400000 / 7);
  return { year, week, label: `${year}-W${String(week).padStart(2, "0")}` };
}

export function shortDay(value) {
  const date = parseDay(value);
  if (!date) return String(value || "");
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function priorWeekSunday(boardDate) {
  const date = parseDay(boardDate);
  if (!date) return null;
  const dow = date.getUTCDay();
  const thisSunday = new Date(date);
  thisSunday.setUTCDate(date.getUTCDate() - dow);
  const prev = new Date(thisSunday);
  prev.setUTCDate(thisSunday.getUTCDate() - 7);
  return prev.toISOString().slice(0, 10);
}

export function buildHarmonyUrl(host, { path, serviceAreaId, sunday }) {
  return (
    String(host || "") +
    String(path || "") +
    `?localDate=${encodeURIComponent(sunday || "")}` +
    `&serviceAreaId=${encodeURIComponent(serviceAreaId || "")}`
  );
}

export function buildExportUrl(exportPath, { sunday, providerId, serviceAreaId }) {
  return (
    String(exportPath || "") +
    `?localDate=${encodeURIComponent(sunday || "")}` +
    `&providerId=${encodeURIComponent(providerId || "")}` +
    `&serviceAreaId=${encodeURIComponent(serviceAreaId || "")}`
  );
}

export function buildWorkEventsUrl(path, serviceAreaId, day) {
  return (
    String(path || "") +
    `?serviceAreaId=${encodeURIComponent(serviceAreaId || "")}` +
    `&date=${encodeURIComponent(day || "")}`
  );
}

export function weekDays(sunday) {
  const start = parseDay(sunday);
  if (!start || start.getUTCDay() !== 0) return [];
  const out = [];
  for (let i = 0; i < 7; i++) {
    out.push(new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10));
  }
  return out;
}

export function dayLabel(value) {
  const date = parseDay(value);
  if (!date) return String(value || "");
  const wd = date.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  const md = date.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  return `${wd} ${md}`;
}

export function dayClosesAt(body) {
  const deadline = body?.disputeWindow?.disputeDeadline;
  const ms = typeof deadline === "string" ? Date.parse(deadline) : NaN;
  return Number.isFinite(ms) ? ms : 0;
}

export function dayHasWork(body) {
  const events = body?.workEvents || {};
  if (Array.isArray(events.confirmedWork) && events.confirmedWork.length > 0) return true;
  const routes = events.workSummary?.routeSummary;
  return !!routes && Number(routes.completedRoutes) > 0;
}

export function dayStatusFromEvents(body, nowMs) {
  const closesAt = dayClosesAt(body);
  if (!closesAt) return "";
  if (closesAt <= nowMs) return "approved";
  return dayHasWork(body) ? "review" : "none";
}

export function findServiceArea(areas, serviceAreaId) {
  const list = Array.isArray(areas) ? areas : [];
  for (const row of list) {
    if (row && String(row.serviceAreaId || "") === String(serviceAreaId || "")) return row;
  }
  return null;
}

function dayShortName(label) {
  const first = String(label || "").trim().split(/\s+/)[0] || "";
  return first.slice(0, 3);
}

const STATUS_WORDS = { review: "still open for changes", none: "no data yet" };

export function weekVerdict(days) {
  const list = Array.isArray(days) ? days : [];
  if (list.length !== 7) {
    return { approved: false, reason: "the Work Summary Tool didn't show all seven days" };
  }
  const groups = {};
  const order = [];
  for (const d of list) {
    if (d.status === "approved") continue;
    const key = STATUS_WORDS[d.status] ? d.status : "none";
    if (!groups[key]) {
      groups[key] = [];
      order.push(key);
    }
    groups[key].push(dayShortName(d.label) || "?");
  }
  if (!order.length) return { approved: true, reason: "" };
  return {
    approved: false,
    reason: order
      .map((key) => `${groups[key].join(", ")} ${STATUS_WORDS[key]}`)
      .join("; "),
  };
}

export function weekTokenPresent(name, weekNum) {
  if (!name || !weekNum) return false;
  return new RegExp(`week[-_ ]?0?${Number(weekNum)}(?!\\d)`, "i").test(String(name));
}

export function codeTokenPresent(name, code) {
  if (!name || !code) return false;
  return new RegExp(`(^|[^A-Z0-9])${String(code).toUpperCase()}([^A-Z0-9]|$)`, "i").test(String(name));
}

export function pickCapacityLink(links, pattern, weekNum) {
  let re;
  try {
    re = new RegExp(pattern, "i");
  } catch {
    return null;
  }
  for (const l of links || []) {
    if (l && re.test(String(l.name || "")) && weekTokenPresent(l.name, weekNum)) return l;
  }
  return null;
}

export function countWeekFiles(links, weekNum) {
  return (links || []).filter((l) => l && weekTokenPresent(l.name, weekNum)).length;
}

export function isZipBytes(bytes) {
  return (
    !!bytes &&
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

export function buildSupplementaryPerfUrl(station, companyId, weekLabel) {
  const u = new URL("https://logistics.amazon.com/performance");
  u.searchParams.set("pageId", "dsp_supp_reports");
  u.searchParams.set("navMenuVariant", "external");
  u.searchParams.set("station", station);
  if (companyId) u.searchParams.set("companyId", companyId);
  u.searchParams.set("tabId", "safety-dsp-weekly-tab");
  u.searchParams.set("timeFrame", "Weekly");
  if (weekLabel) u.searchParams.set("to", weekLabel);
  return u.toString();
}

export const RECON_PATHS = {
  HARMONY_PATH: "/harmony/v2/",
  EXPORT_PATH: "/harmony/api/v2/worksheets/dspWeeklyReport.zip",
  SERVICE_AREAS_PATH: "/harmony/api/v2/service-areas",
  WORK_EVENTS_PATH: "/harmony/api/v2/work-events",
  CAPACITY_MATCH: "Capacity[-_ ]?Reliability.*\\.xlsx$",
  MAX_FILE_BYTES: 25 * 1024 * 1024,
};