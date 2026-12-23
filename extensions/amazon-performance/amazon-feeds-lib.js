import * as efr from "./efr-summary.js";
import * as perf from "./perf-daily-feed.js";

export const FEEDS = ["capacity_plan", "weekly_roster", "safety_da_daily", "fleet_payment"];
export const SAFETY_DATASET = "dsp_station_daily_safety_oss_intraday";

export const LIMITS = {
  CAPACITY_MAX_DAYS: 28,
  ROSTER_MAX_DAYS: 14,
  SAFETY_DAYS: 7,
  FLEET_WEEKS: 5,
  ROWS_PER_DAY: 200,
  ASSOCIATES: 3000,
  RESERVATIONS_PER_ASSOCIATE: 60,
  SAFETY_ROWS: 6000,
};

export const SPANS = {
  capacity_plan: { min: 1, max: 4, def: 4 },
  weekly_roster: { min: 1, max: 8, def: 4 },
  safety_da_daily: { min: 1, max: 7, def: 7 },
  fleet_payment: { min: 1, max: 12, def: 5 },
};

export function spanOf(spans, feed) {
  const rule = SPANS[feed];
  const v = spans && typeof spans === "object" ? spans[feed] : undefined;
  return typeof v === "number" && Math.floor(v) === v && v >= rule.min && v <= rule.max ? v : rule.def;
}

export function readSpans(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const feed of Object.keys(SPANS)) {
    if (Object.prototype.hasOwnProperty.call(raw, feed) && spanOf(raw, feed) === raw[feed]) {
      out[feed] = raw[feed];
    }
  }
  return out;
}

export const DEFAULT_URLS = {
  ROUTE_PLAN_URL: "https://logistics.amazon.com/scheduling/home/api/v2/route-plan",
  ROSTERS_URL: "https://logistics.amazon.com/schedulingV2/home/api/v4/rosters",
  PERF_DATA_URL: "https://logistics.amazon.com/performance/api/v1/getData",
  FLEET_BASE_URL: "https://logistics.amazon.com/fleet-management",
};

const DAY_MS = 864e5;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAID_RE = /^[A-Za-z0-9-]{8,64}$/;
const STATION_RE = /^[A-Z0-9]{2,8}$/;

export function parseDay(iso) {
  if (typeof iso !== "string" || !DATE_RE.test(iso)) return null;
  const y = +iso.slice(0, 4);
  const m = +iso.slice(5, 7);
  const d = +iso.slice(8, 10);
  const ms = Date.UTC(y, m - 1, d);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  return ms;
}

function formatDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  const ms = parseDay(iso);
  if (ms == null) throw new Error(`amazon-feeds: not a YYYY-MM-DD day: ${String(iso)}`);
  return formatDay(ms + n * DAY_MS);
}

function spanDays(from, to) {
  const a = parseDay(from);
  const b = parseDay(to);
  if (a == null || b == null || b < a) return 0;
  return Math.round((b - a) / DAY_MS) + 1;
}

export function sundayOf(iso) {
  const ms = parseDay(iso);
  if (ms == null) throw new Error(`amazon-feeds: not a YYYY-MM-DD day: ${String(iso)}`);
  return formatDay(ms - new Date(ms).getUTCDay() * DAY_MS);
}

function inWindow(iso, win) {
  return parseDay(iso) != null && iso >= win.from && iso <= win.to;
}

export function amazonWeekFor(boardDate, weeksAgo) {
  if (parseDay(boardDate) == null) {
    throw new Error(`amazon-feeds: not a YYYY-MM-DD day: ${String(boardDate)}`);
  }
  const p = boardDate.split("-");
  const w = efr.amazonWeek(new Date(+p[0], +p[1] - 1, +p[2]).getTime(), weeksAgo);
  const want = addDays(sundayOf(boardDate), -7 * weeksAgo);
  if (w.weekStart !== want) {
    throw new Error(`amazon-feeds: week maths disagree (${w.weekStart} vs ${want})`);
  }
  return w;
}

export function windowsFor(boardDate, spans) {
  if (parseDay(boardDate) == null) {
    throw new Error(`amazon-feeds: board date must be YYYY-MM-DD, got ${String(boardDate)}`);
  }
  const s = sundayOf(boardDate);
  const weeks = [];
  for (let k = spanOf(spans, "fleet_payment") - 1; k >= 0; k--) weeks.push(amazonWeekFor(boardDate, k));

  const rosterWeeks = spanOf(spans, "weekly_roster");
  const roster = [];
  let end = addDays(s, 6);
  let from = addDays(s, -7 * (rosterWeeks - 1));
  while (from <= end) {
    let to = addDays(from, LIMITS.ROSTER_MAX_DAYS - 1);
    if (to > end) to = end;
    roster.push({ from, to });
    from = addDays(to, 1);
  }
  return {
    sunday: s,
    capacity: { from: s, to: addDays(s, 7 * spanOf(spans, "capacity_plan") - 1) },
    roster,
    rosterCap: Math.max(LIMITS.RESERVATIONS_PER_ASSOCIATE, rosterWeeks * 15),
    safety: { from: addDays(boardDate, -(spanOf(spans, "safety_da_daily") - 1)), to: boardDate },
    fleetWeeks: weeks,
  };
}

function q(pairs) {
  return pairs.map((p) => `${encodeURIComponent(p[0])}=${encodeURIComponent(p[1])}`).join("&");
}

function needSaid(said) {
  const s = String(said || "").trim();
  if (!SAID_RE.test(s)) throw new Error("amazon-feeds: a service area id is required");
  return s;
}

function needWindow(win, maxDays) {
  const n = win ? spanDays(win.from, win.to) : 0;
  if (!n) throw new Error("amazon-feeds: bad window");
  if (n > maxDays) throw new Error(`amazon-feeds: window of ${n} days is over Amazon's ${maxDays}`);
}

export function buildCapacityUrl(baseUrl, said, win) {
  needWindow(win, LIMITS.CAPACITY_MAX_DAYS);
  return `${baseUrl || DEFAULT_URLS.ROUTE_PLAN_URL}?${q([
    ["serviceAreaId", needSaid(said)],
    ["fromDate", win.from],
    ["toDate", win.to],
    ["includeCapcoms", "true"],
  ])}`;
}

export function buildRosterUrl(baseUrl, said, win) {
  needWindow(win, LIMITS.ROSTER_MAX_DAYS);
  return `${baseUrl || DEFAULT_URLS.ROSTERS_URL}?${q([
    ["fromDate", win.from],
    ["serviceAreaId", needSaid(said)],
    ["toDate", win.to],
  ])}`;
}

export function buildSafetyUrl(baseUrl, ctx, win) {
  needWindow(win, LIMITS.SAFETY_DAYS);
  const c = ctx || {};
  const station = String(c.station || "")
    .trim()
    .toUpperCase();
  const dsp = perf.normalizeDspCode(c.dsp);
  const companyId = perf.normalizeCompanyId(c.companyId);
  if (!STATION_RE.test(station)) throw new Error("amazon-feeds: a station code is required");
  if (!dsp || !companyId) throw new Error("perf identity unknown (DSP code / Amazon company id)");
  return `${baseUrl || DEFAULT_URLS.PERF_DATA_URL}?${q([
    ["station", station],
    ["dsp", dsp],
    ["dspId", companyId],
    ["timeFrame", "Daily"],
    ["from", win.from],
    ["to", win.to],
    ["dataSetId", SAFETY_DATASET],
  ])}`;
}

export function buildServiceStationsUrl(fleetBase) {
  return efr.buildServiceStationsUrl(fleetBase || DEFAULT_URLS.FLEET_BASE_URL);
}

export function buildAfsUrl(fleetBase, week, said) {
  return efr.buildAfsSummaryUrl(
    fleetBase || DEFAULT_URLS.FLEET_BASE_URL,
    week.year,
    week.weekNo,
    needSaid(said)
  );
}

export function buildLmrUrl(fleetBase, week, said) {
  const base = String(fleetBase || DEFAULT_URLS.FLEET_BASE_URL).replace(/\/+$/, "");
  return `${base}/api/lmr-allocation?${q([
    ["year", String(week.year)],
    ["weekNo", String(week.weekNo)],
    ["serviceAreaId", needSaid(said)],
  ])}`;
}

export function serviceAreaIdFor(json, code) {
  return efr.serviceAreaIdFor(json, code);
}

function isObj(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function text(v, max) {
  if (typeof v === "string") return v.trim().slice(0, max || 200);
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return null;
}

function num(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function otherArea(rec, said) {
  const s = typeof rec.serviceAreaId === "string" ? rec.serviceAreaId.trim().toLowerCase() : "";
  return !!s && s !== String(said).trim().toLowerCase();
}

function shortList(v, max) {
  if (!Array.isArray(v)) return [];
  return v
    .filter(
      (x) => typeof x === "string" || (typeof x === "number" && Number.isFinite(x)) || isObj(x)
    )
    .slice(0, max || 50);
}

export function trimCapacity(json, win, said) {
  const byDate =
    json && isObj(json.data) && isObj(json.data.planSummariesByDate)
      ? json.data.planSummariesByDate
      : null;
  if (!byDate) {
    throw new Error(
      `unexpected route-plan answer${json && json.error ? `: ${text(JSON.stringify(json.error), 120)}` : ""}`
    );
  }
  const out = {};
  let dropped = 0;
  for (const day of Object.keys(byDate)) {
    const rows = byDate[day];
    if (!inWindow(day, win) || !Array.isArray(rows)) continue;
    const kept = [];
    for (const r of rows) {
      if (!isObj(r)) continue;
      if (otherArea(r, said)) {
        dropped++;
        continue;
      }
      if (kept.length < LIMITS.ROWS_PER_DAY) kept.push(r);
    }
    out[day] = kept;
  }
  return { feed: { from: win.from, to: win.to, planSummariesByDate: out }, dropped };
}

const ASSOCIATE_TEXT = [
  "driverPersonId",
  "driverProviderId",
  "driverName",
  "employeeId",
  "driverOperationalStatus",
  "leadDACategory",
];
const RES_TEXT = [
  "providerReservationId",
  "status",
  "serviceTypeName",
  "serviceTypeId",
  "requiredPosition",
];
const RES_NUM = ["startTimeInMinutes", "startTimeInEpoch", "durationInMinutes", "clockInEpoch", "clockOutEpoch"];

function pickReservation(day, r) {
  const o = { date: day };
  for (const k of RES_TEXT) o[k] = text(r[k], 200);
  for (const k of RES_NUM) o[k] = num(r[k]);
  o.requiredQualifications = shortList(r.requiredQualifications);
  return o;
}

export function trimRoster(json, win, said) {
  const list = json && Array.isArray(json.data) ? json.data : null;
  if (!list) {
    throw new Error(
      `unexpected rosters answer${json && json.error ? `: ${text(JSON.stringify(json.error), 120)}` : ""}`
    );
  }
  const out = [];
  let dropped = 0;
  for (const a of list) {
    if (!isObj(a)) continue;
    if (otherArea(a, said)) {
      dropped++;
      continue;
    }
    const person = {};
    for (const k of ASSOCIATE_TEXT) person[k] = text(a[k], k === "driverName" ? 120 : 80);
    if (!person.driverPersonId && !person.driverProviderId) continue;
    person.positions = shortList(a.positions);
    person.qualifications = shortList(a.qualifications);
    person.reservations = [];
    const map = isObj(a.reservationsMap) ? a.reservationsMap : {};
    for (const day of Object.keys(map).sort()) {
      if (!inWindow(day, win) || !Array.isArray(map[day])) continue;
      for (const r of map[day]) {
        if (!isObj(r)) continue;
        if (otherArea(r, said)) {
          dropped++;
          continue;
        }
        person.reservations.push(pickReservation(day, r));
      }
    }
    out.push(person);
  }
  return { associates: out, dropped };
}

function reservationKey(r) {
  return r.providerReservationId || [r.date, r.startTimeInEpoch, r.serviceTypeId].join("|");
}

export function mergeRoster(parts, cap) {
  const perAssociate =
    typeof cap === "number" && cap > 0 ? cap : LIMITS.RESERVATIONS_PER_ASSOCIATE;
  const byId = {};
  const order = [];
  for (const part of parts || []) {
    for (const a of part || []) {
      const id = a.driverPersonId ? `p:${a.driverPersonId}` : `v:${a.driverProviderId}`;
      let cur = byId[id];
      if (!cur) {
        cur = byId[id] = { person: {}, res: {} };
        order.push(id);
      }
      for (const k of Object.keys(a)) {
        if (k === "reservations") continue;
        const v = a[k];
        if (v != null && !(Array.isArray(v) && !v.length)) cur.person[k] = v;
        else if (!(k in cur.person)) cur.person[k] = v;
      }
      for (const r of a.reservations) cur.res[reservationKey(r)] = r;
    }
  }
  const out = [];
  for (let i = 0; i < order.length && out.length < LIMITS.ASSOCIATES; i++) {
    const e = byId[order[i]];
    let res = Object.keys(e.res).map((k) => e.res[k]);
    if (!res.length) continue;
    res.sort((x, y) =>
      x.date < y.date ? -1 : x.date > y.date ? 1 : (x.startTimeInEpoch || 0) - (y.startTimeInEpoch || 0)
    );
    e.person.reservations = res.slice(0, perAssociate);
    out.push(e.person);
  }
  return out;
}

export function trimSafety(json, win, stationCode) {
  const body =
    typeof json === "string"
      ? (() => {
          try {
            return JSON.parse(json);
          } catch {
            return null;
          }
        })()
      : json;
  if (!body || !isObj(body.tableData)) throw new Error("unexpected getData answer");
  const want = String(stationCode || "")
    .trim()
    .toUpperCase();
  let dropped = 0;
  const rows = perf.parseRows(body, SAFETY_DATASET).filter((r) => {
    const code =
      typeof r.station_code === "string" ? r.station_code.trim().toUpperCase() : "";
    if (code === want) return true;
    dropped++;
    return false;
  });
  return {
    feed: { from: win.from, to: win.to, rows: rows.slice(0, LIMITS.SAFETY_ROWS) },
    dropped,
  };
}

export function rawObject(json) {
  return isObj(json) ? json : null;
}