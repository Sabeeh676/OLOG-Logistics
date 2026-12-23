import * as lib from "./amazon-feeds-lib.js";
import { postAmazonFeeds } from "./sync.js";
import { jobEnabled } from "./plugin-config.js";

const JOB_TO_FEED = {
  capacity_plan: "capacity_plan",
  weekly_roster: "weekly_roster",
  daily_safety: "safety_da_daily",
  fleet_payment: "fleet_payment",
};

const FEED_LABELS = {
  capacity_plan: "Capacity plan",
  weekly_roster: "Weekly roster",
  safety_da_daily: "Daily safety",
  fleet_payment: "Fleet payment",
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function pauseMs() {
  const lo = 400;
  const hi = 1200;
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

async function fetchAmazonJson(url, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const response = await fetch(url, { credentials: "include", redirect: "follow", signal: ctrl.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error("Amazon did not return JSON.");
    }
  } finally {
    clearTimeout(timer);
  }
}

function dropNote(n, what) {
  return `dropped ${n} record${n === 1 ? "" : "s"} from ${what}`;
}

function buildSkipList(pluginConfig, onlyJobId) {
  if (onlyJobId && JOB_TO_FEED[onlyJobId]) {
    return lib.FEEDS.filter((f) => f !== JOB_TO_FEED[onlyJobId]);
  }
  return lib.FEEDS.filter((feed) => {
    const job = Object.entries(JOB_TO_FEED).find(([, f]) => f === feed)?.[0];
    return !job || !jobEnabled(pluginConfig, job);
  });
}

export function anyAmazonFeedJobEnabled(pluginConfig) {
  return Object.keys(JOB_TO_FEED).some((job) => jobEnabled(pluginConfig, job));
}

async function collectFeedsForStation(opts) {
  const {
    station,
    boardDate,
    dsp,
    companyId,
    serviceAreaId: jobSaid,
    spans,
    skipped,
    onStatus,
  } = opts;
  const win = lib.windowsFor(boardDate, spans);
  const feeds = {};
  const errors = {};
  let sent = 0;

  async function get(url) {
    if (sent++ > 0) await sleep(pauseMs());
    return fetchAmazonJson(url);
  }

  const want = {};
  for (const f of lib.FEEDS) want[f] = !skipped.includes(f);

  let listed = null;
  let lookupError = "";
  if (want.fleet_payment || (!jobSaid && (want.capacity_plan || want.weekly_roster))) {
    try {
      listed = lib.serviceAreaIdFor(
        await get(lib.buildServiceStationsUrl(lib.DEFAULT_URLS.FLEET_BASE_URL)),
        station
      );
      if (!listed) lookupError = `Amazon does not list station ${station}`;
    } catch (e) {
      lookupError = `station list: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  const said = jobSaid || listed || "";

  if (want.capacity_plan) {
    onStatus?.(`reading capacity plan for ${station}…`);
    try {
      if (!said) throw new Error(`no service area id for ${station}`);
      const cap = lib.trimCapacity(
        await get(lib.buildCapacityUrl(lib.DEFAULT_URLS.ROUTE_PLAN_URL, said, win.capacity)),
        win.capacity,
        said
      );
      feeds.capacity_plan = cap.feed;
      if (cap.dropped) errors.capacity_plan = dropNote(cap.dropped, "another service area");
    } catch (e) {
      errors.capacity_plan = e instanceof Error ? e.message : String(e);
    }
  }

  if (want.weekly_roster) {
    onStatus?.(`reading weekly roster for ${station}…`);
    const parts = [];
    const rosterWins = [];
    const rosterFails = [];
    let rosterDropped = 0;
    for (const rw of win.roster) {
      try {
        if (!said) throw new Error(`no service area id for ${station}`);
        const ro = lib.trimRoster(
          await get(lib.buildRosterUrl(lib.DEFAULT_URLS.ROSTERS_URL, said, rw)),
          rw,
          said
        );
        parts.push(ro.associates);
        rosterWins.push({ from: rw.from, to: rw.to });
        rosterDropped += ro.dropped;
      } catch (e) {
        rosterFails.push(`${rw.from}..${rw.to}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (rosterWins.length) {
      feeds.weekly_roster = {
        windows: rosterWins,
        associates: lib.mergeRoster(parts, win.rosterCap),
      };
      const rosterNotes = rosterFails.map((f) => `window ${f}`);
      if (rosterDropped) rosterNotes.push(dropNote(rosterDropped, "another service area"));
      if (rosterNotes.length) errors.weekly_roster = rosterNotes.join("; ");
    } else {
      errors.weekly_roster = rosterFails.join("; ");
    }
  }

  if (want.safety_da_daily) {
    onStatus?.(`reading daily safety for ${station}…`);
    try {
      const sUrl = lib.buildSafetyUrl(
        lib.DEFAULT_URLS.PERF_DATA_URL,
        { station, dsp, companyId },
        win.safety
      );
      const saf = lib.trimSafety(await get(sUrl), win.safety, station);
      feeds.safety_da_daily = saf.feed;
      if (saf.dropped) errors.safety_da_daily = dropNote(saf.dropped, "another station");
    } catch (e) {
      errors.safety_da_daily = e instanceof Error ? e.message : String(e);
    }
  }

  if (want.fleet_payment) {
    onStatus?.(`reading fleet payment for ${station}…`);
    if (!listed) {
      errors.fleet_payment = lookupError;
    } else if (jobSaid && jobSaid.toLowerCase() !== listed.toLowerCase()) {
      errors.fleet_payment = `Amazon lists ${station} under another service area than OLOG has`;
    } else {
      const weeks = [];
      let fails = 0;
      for (const wk of win.fleetWeeks) {
        const entry = { year: wk.year, weekNo: wk.weekNo, weekStart: wk.weekStart, afs: null, lmr: null };
        try {
          entry.afs = lib.rawObject(
            await get(lib.buildAfsUrl(lib.DEFAULT_URLS.FLEET_BASE_URL, wk, listed))
          );
        } catch {
          fails++;
        }
        try {
          entry.lmr = lib.rawObject(
            await get(lib.buildLmrUrl(lib.DEFAULT_URLS.FLEET_BASE_URL, wk, listed))
          );
        } catch {
          fails++;
        }
        weeks.push(entry);
      }
      const any = weeks.some((x) => x.afs || x.lmr);
      if (any) {
        feeds.fleet_payment = { weeks };
        if (fails) errors.fleet_payment = `${fails} of ${weeks.length * 2} fleet payment requests failed`;
      } else {
        errors.fleet_payment = "no fleet payment week could be read";
      }
    }
  }

  const ordered = {};
  for (const f of lib.FEEDS) {
    if (feeds[f]) ordered[f] = feeds[f];
  }
  return {
    station,
    date: boardDate,
    feeds: ordered,
    errors,
    skipped: skipped.slice(),
  };
}

function summarizeResult(result) {
  const got = Object.keys(result.feeds);
  if (!got.length) {
    const wanted = lib.FEEDS.filter((f) => !result.skipped.includes(f));
    const why = wanted.map((f) => `${FEED_LABELS[f] || f}: ${result.errors[f] || "?"}`).join("; ");
    return `${result.station}: no Amazon feeds read (${why}).`;
  }
  const names = got.map((k) => FEED_LABELS[k] || k);
  return `${result.station}: saved ${names.join(", ")}.`;
}

/**
 * Pull Amazon scheduling/safety/fleet feed APIs (no Amazon tab) and POST to OLOG.
 */
export async function publishAmazonDataFeeds(stored, pluginConfig, importCtx, options = {}) {
  if (!anyAmazonFeedJobEnabled(pluginConfig) && !options.onlyJobId) {
    return "Amazon data feeds: skipped (all disabled in OLOG settings).";
  }

  const boardDate = importCtx.importDay;
  if (lib.parseDay(boardDate) == null) {
    return "Amazon data feeds: board date is missing.";
  }

  const stations =
    Array.isArray(pluginConfig?.stations) && pluginConfig.stations.length > 0
      ? pluginConfig.stations
      : [{ code: importCtx.stationCode || pluginConfig?.defaultStationCode || "WNY2" }];

  const skipped = buildSkipList(pluginConfig, options.onlyJobId);
  const spans = lib.readSpans(pluginConfig?.dailySync?.feedSpans);
  const lines = [];

  for (const stationRow of stations) {
    const station = String(stationRow.code || "")
      .trim()
      .toUpperCase();
    if (!station) continue;

    let result;
    try {
      result = await collectFeedsForStation({
        station,
        boardDate,
        dsp: importCtx.dspCode,
        companyId: importCtx.companyId,
        serviceAreaId: stationRow.serviceAreaId || pluginConfig?.amazon?.serviceAreaId,
        spans,
        skipped,
        onStatus: options.onStatus,
      });
    } catch (e) {
      lines.push(
        `${station}: Amazon feeds failed (${e instanceof Error ? e.message : String(e)}).`
      );
      continue;
    }

    const got = Object.keys(result.feeds);
    if (!got.length) {
      lines.push(summarizeResult(result));
      continue;
    }

    try {
      const summary = await postAmazonFeeds(stored, {
        station,
        boardDate,
        feeds: result.feeds,
        errors: result.errors,
        skipped: result.skipped,
      });
      lines.push(summary || summarizeResult(result));
    } catch (e) {
      lines.push(
        `${station}: could not save feeds (${e instanceof Error ? e.message : String(e)}).`
      );
    }
  }

  return lines.length ? lines.join(" ") : "Amazon data feeds: nothing to sync.";
}