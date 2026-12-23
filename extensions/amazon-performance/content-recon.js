/**
 * Invoice recon capture on logistics.amazon.com (isolated from content.js).
 * Messages: OLOG_RECON_CAPTURE_WST, OLOG_RECON_FIND_CAPACITY
 */
(function () {
  if (globalThis.__OLOG_RECON_CS__) return;
  globalThis.__OLOG_RECON_CS__ = true;

  const HOST = "https://logistics.amazon.com";
  const PATHS = {
    EXPORT_PATH: "/harmony/api/v2/worksheets/dspWeeklyReport.zip",
    SERVICE_AREAS_PATH: "/harmony/api/v2/service-areas",
    WORK_EVENTS_PATH: "/harmony/api/v2/work-events",
    CAPACITY_MATCH: "Capacity[-_ ]?Reliability.*\\.xlsx$",
    MAX_FILE_BYTES: 25 * 1024 * 1024,
    WST_TIMEOUT_MS: 30000,
    CAPACITY_TIMEOUT_MS: 45000,
    CAPACITY_SETTLE_MS: 6000,
  };
  const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const DAY = /^\d{4}-\d{2}-\d{2}$/;

  function parseDay(value) {
    if (typeof value !== "string" || !DAY.test(value)) return null;
    const p = value.split("-").map(Number);
    const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    if (d.getUTCMonth() !== p[1] - 1 || d.getUTCDate() !== p[2]) return null;
    return d;
  }

  function weekDays(sunday) {
    const start = parseDay(sunday);
    if (!start || start.getUTCDay() !== 0) return [];
    const out = [];
    for (let i = 0; i < 7; i++) out.push(new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10));
    return out;
  }

  function dayClosesAt(body) {
    const ms = Date.parse(body?.disputeWindow?.disputeDeadline || "");
    return Number.isFinite(ms) ? ms : 0;
  }

  function dayHasWork(body) {
    const events = body?.workEvents || {};
    if (Array.isArray(events.confirmedWork) && events.confirmedWork.length) return true;
    const routes = events.workSummary?.routeSummary;
    return !!routes && Number(routes.completedRoutes) > 0;
  }

  function dayStatus(body, now) {
    const closesAt = dayClosesAt(body);
    if (!closesAt) return "";
    if (closesAt <= now) return "approved";
    return dayHasWork(body) ? "review" : "none";
  }

  function weekVerdict(days) {
    if (days.length !== 7) return { approved: false, reason: "not all seven days" };
    const bad = days.filter((d) => d.status !== "approved");
    if (!bad.length) return { approved: true, reason: "" };
    return { approved: false, reason: bad.map((d) => d.status).join(", ") };
  }

  function findArea(areas, said) {
    for (const a of areas || []) {
      if (a && String(a.serviceAreaId) === String(said)) return a;
    }
    return null;
  }

  function isZip(bytes) {
    return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  }

  function toB64(buf) {
    const bytes = new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }

  function fail(reason, detail) {
    return { ok: false, reason, detail: detail || "" };
  }

  function notAvailable(reason, detail) {
    return { ok: false, notAvailable: true, reason, detail: detail || "" };
  }

  function getJson(url) {
    return fetch(url, { credentials: "include" }).then((r) => {
      if (!r.ok) throw new Error("http-" + r.status);
      return r.json();
    });
  }

  function withTimeout(p, ms) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("timeout")), ms);
      p.then(
        (v) => {
          clearTimeout(t);
          resolve(v);
        },
        (e) => {
          clearTimeout(t);
          reject(e);
        }
      );
    });
  }

  function captureWst(msg) {
    const code = String(msg.stationCode || "").toUpperCase();
    const said = String(msg.serviceAreaId || "");
    const days = weekDays(msg.sunday);
    if (!said || days.length !== 7) return Promise.resolve(fail("bad-request"));

    const work = getJson(HOST + PATHS.SERVICE_AREAS_PATH).then((areas) => {
      const area = findArea(areas, said);
      if (!area) return { area: null, bodies: [] };
      return Promise.all(
        days.map((day) => getJson(HOST + PATHS.WORK_EVENTS_PATH + `?serviceAreaId=${encodeURIComponent(said)}&date=${encodeURIComponent(day)}`))
      ).then((bodies) => ({ area, bodies }));
    });

    return withTimeout(work, PATHS.WST_TIMEOUT_MS)
      .then((week) => {
        if (!week.area) return fail("station-not-listed");
        const areaCode = String(week.area.stationCode || "").toUpperCase();
        if (code && areaCode && areaCode !== code) return fail("wrong-station", areaCode);
        const statuses = week.bodies.map((b) => dayStatus(b, Date.now()));
        if (statuses.some((s) => !s)) return fail("status-unreadable");
        if (!week.bodies.some(dayHasWork)) return notAvailable("no-data");
        const verdict = weekVerdict(
          days.map((day, i) => ({
            status: statuses[i],
            label: day,
          }))
        );
        if (!verdict.approved) {
          const held = notAvailable("not-approved", verdict.reason);
          const closesAt = Math.max(...week.bodies.map(dayClosesAt));
          held.until = new Date(closesAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
          return held;
        }
        const first = week.bodies[0]?.workEvents || {};
        const providerId = String(msg.providerId || first.providerId || "");
        if (!providerId) return fail("no-provider");
        const url =
          HOST +
          PATHS.EXPORT_PATH +
          `?localDate=${encodeURIComponent(msg.sunday)}` +
          `&providerId=${encodeURIComponent(providerId)}` +
          `&serviceAreaId=${encodeURIComponent(said)}`;
        return fetch(url, { credentials: "include" })
          .then((r) => {
            if (!r.ok) throw new Error("zip-http-" + r.status);
            return r.arrayBuffer();
          })
          .then((buf) => {
            const bytes = new Uint8Array(buf);
            if (bytes.length > PATHS.MAX_FILE_BYTES) return fail("too-large");
            if (!isZip(bytes)) return fail("not-a-zip");
            return {
              ok: true,
              name: `WST-${code || "station"}-${msg.sunday}.zip`,
              mime: "application/zip",
              bytesB64: toB64(buf),
            };
          });
      })
      .catch(() => fail("page-not-loaded"));
  }

  function listReportLinks() {
    const out = [];
    document.querySelectorAll("a[href]").forEach((a) => {
      const name = (a.getAttribute("download") || a.textContent || "").trim();
      if (/\.(pdf|csv|xlsx)$/i.test(name)) out.push({ name, href: a.href });
    });
    return out;
  }

  function weekToken(name, weekNum) {
    return new RegExp(`week[-_ ]?0?${Number(weekNum)}(?!\\d)`, "i").test(String(name));
  }

  function pickCapacity(links, weekNum) {
    const re = new RegExp(PATHS.CAPACITY_MATCH, "i");
    for (const l of links) {
      if (re.test(l.name) && weekToken(l.name, weekNum)) return l;
    }
    return null;
  }

  function findCapacity(msg) {
    const weekNum = Number(msg.weekNum);
    const code = String(msg.stationCode || "").toUpperCase();
    const started = Date.now();
    let listedAt = 0;

    return new Promise((resolve) => {
      function tick() {
        try {
          const se = document.scrollingElement || document.documentElement;
          if (se) se.scrollTop = se.scrollHeight;
        } catch {
          /* ignore */
        }
        const links = listReportLinks();
        const picked = pickCapacity(links, weekNum);
        if (picked) {
          resolve({ picked });
          return;
        }
        if (links.some((l) => weekToken(l.name, weekNum))) {
          if (!listedAt) listedAt = Date.now();
          if (Date.now() - listedAt >= PATHS.CAPACITY_SETTLE_MS) {
            resolve({ absent: true });
            return;
          }
        }
        if (Date.now() - started > PATHS.CAPACITY_TIMEOUT_MS) {
          resolve({ timedOut: true, listed: links.length });
          return;
        }
        setTimeout(tick, 400);
      }
      tick();
    }).then((found) => {
      if (found.absent || (found.timedOut && found.listed > 0)) return notAvailable("not-posted");
      if (found.timedOut) return fail("list-timeout");
      const picked = found.picked;
      if (code && !new RegExp(`(^|[^A-Z0-9])${code}([^A-Z0-9]|$)`, "i").test(picked.name)) {
        return fail("wrong-station", picked.name);
      }
      return chrome.runtime
        .sendMessage({ type: "OLOG_PERF_FETCH_URL", url: picked.href })
        .then((res) => {
          if (!res?.ok || !res.bytesB64) return fail("fetch-failed", res?.reason || "");
          const head = atob(res.bytesB64.slice(0, 12));
          const bytes = new Uint8Array(head.length);
          for (let i = 0; i < head.length; i++) bytes[i] = head.charCodeAt(i);
          if (!isZip(bytes)) return fail("not-an-xlsx");
          if (res.bytesB64.length > (PATHS.MAX_FILE_BYTES * 4) / 3 + 4) return fail("too-large");
          return { ok: true, name: picked.name, mime: XLSX_MIME, bytesB64: res.bytesB64 };
        });
    });
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || (msg.type !== "OLOG_RECON_CAPTURE_WST" && msg.type !== "OLOG_RECON_FIND_CAPACITY")) {
      return;
    }
    const work =
      msg.type === "OLOG_RECON_CAPTURE_WST"
        ? captureWst(msg)
        : findCapacity(msg);
    work
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse(fail(String(err?.message || err || "capture-failed"))));
    return true;
  });
})();