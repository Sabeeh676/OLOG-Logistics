/** Weekly EFR / fleet service-area helpers (DriveIQ-aligned, read-only GETs). */

const DAY_MS = 864e5;
const MAX_COUNT = 100000;

const COUNT_FIELDS = {
  weeklyMaxBranded: ["plannedAFSSummary", "maxWeeklyBrandedVehicles"],
  plannedVehicles: ["plannedAFSSummary", "plannedVehicles"],
  brandedForAllowance: ["allowanceAFSSummary", "eligibleBrandedVehicles"],
  allowance: ["allowanceAFSSummary", "allowanceAFS"],
  supplemental: ["supplementalAFSSummary", "supplementalAFS"],
  eligibleForEfr: ["supplementalAFSSummary", "afsEligibleVehicles"],
  maxWeeklyRoutes: ["supplementalAFSSummary", "maxWeeklyExecutedRoutes"],
  operableBranded: ["supplementalAFSSummary", "operableBrandedVehicles"],
  efrReported: [null, "totalAFS"],
};

function pad2(n) {
  return (n < 10 ? "0" : "") + n;
}

function ymd(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function amazonWeek(nowMs, weeksAgo) {
  const now = new Date(nowMs);
  const sun = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - now.getDay() - 7 * (weeksAgo || 0)
  );
  const sat = new Date(sun.getFullYear(), sun.getMonth(), sun.getDate() + 6);
  const year = sat.getFullYear();
  const jan1 = new Date(year, 0, 1);
  const week1 = new Date(year, 0, 1 - jan1.getDay());
  return {
    year,
    weekNo: Math.round((sun - week1) / (7 * DAY_MS)) + 1,
    weekStart: ymd(sun),
  };
}

function base(baseUrl) {
  return String(baseUrl).replace(/\/+$/, "");
}

export function buildServiceStationsUrl(baseUrl) {
  return `${base(baseUrl)}/api/add-vehicle-form-schema-data?attributes=serviceStations`;
}

export function buildAfsSummaryUrl(baseUrl, year, weekNo, serviceAreaId) {
  const u = new URL(`${base(baseUrl)}/api/afs-summary`);
  u.searchParams.set("year", String(year));
  u.searchParams.set("weekNo", String(weekNo));
  u.searchParams.set("serviceAreaId", String(serviceAreaId));
  return u.toString();
}

export function serviceAreaIdFor(json, stationCode) {
  const want = String(stationCode || "")
    .trim()
    .toUpperCase();
  const list =
    json && json.data && Array.isArray(json.data.serviceStations) ? json.data.serviceStations : [];
  if (!want) return null;
  for (const s of list) {
    const code = String(s?.stationCode || "")
      .trim()
      .toUpperCase();
    if (code === want && s.serviceAreaId) return String(s.serviceAreaId);
  }
  return null;
}

function count(v) {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX_COUNT ? v : null;
}

export function mapAfsSummary(json) {
  const classes =
    json && typeof json === "object"
      ? Object.keys(json).map((k) => json[k])
      : [];
  const rows = classes.filter((c) => c && typeof c === "object");
  if (!rows.length) return null;
  const fields = {};
  for (const key of Object.keys(COUNT_FIELDS)) {
    const path = COUNT_FIELDS[key];
    let sum = 0;
    for (const row of rows) {
      const block = path[0] ? row[path[0]] : row;
      const n = count(block && block[path[1]]);
      if (n == null) {
        sum = null;
        break;
      }
      sum += n;
    }
    fields[key] = sum != null && sum <= MAX_COUNT ? sum : null;
  }
  return fields;
}