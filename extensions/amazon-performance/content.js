function dvicStamp(name) {
  const stamps = String(name).match(/20\d{6}/g);
  if (!stamps || stamps.length === 0) return 0;
  return Number(stamps[stamps.length - 1]);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findDvicWorkbookLinks() {
  const seen = new Set();
  const found = [];

  for (const anchor of document.querySelectorAll("a")) {
    const label = (anchor.textContent || "").replace(/\s+/g, " ").trim();
    const url = anchor.href || "";
    const haystack = `${label} ${url}`;
    if (!/dvic/i.test(haystack) || !/\.xlsx/i.test(haystack)) continue;
    if (!url.startsWith("http") || seen.has(url)) continue;
    seen.add(url);
    const fileName = /\.xlsx/i.test(label)
      ? label
      : decodeURIComponent(url.split("/").pop().split("?")[0] || "dvic.xlsx");
    found.push({ url, fileName });
  }

  found.sort((a, b) => dvicStamp(b.fileName) - dvicStamp(a.fileName) || dvicStamp(b.url) - dvicStamp(a.url));
  return found;
}

function listSupplementaryReports() {
  const lines = pageText()
    .split(/\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const start = lines.findIndex((line) => /^date of creation$/i.test(line));
  if (start < 0) return [];
  const names = [];
  for (const line of lines.slice(start + 1)) {
    if (/\.(xlsx|pdf)$/i.test(line) || /^feedback$/i.test(line)) break;
    if (/^\d{4}-\d{2}-\d{2}/.test(line)) continue;
    if (line.length < 4 || line.length > 140) continue;
    if (!names.includes(line)) names.push(line);
  }
  return names;
}

function listReportFiles() {
  const found = [];
  const seen = new Set();
  for (const anchor of document.querySelectorAll("a")) {
    const label = (anchor.textContent || "").replace(/\s+/g, " ").trim();
    const url = anchor.href || "";
    const fromUrl = decodeURIComponent((url.split("/").pop() || "").split("?")[0] || "");
    const fileName = /\.(xlsx|pdf)$/i.test(label) ? label : fromUrl;
    if (!/\.(xlsx|pdf)$/i.test(fileName) || !url.startsWith("http") || seen.has(url)) continue;
    if (/dvic/i.test(`${fileName} ${label} ${url}`)) continue;
    seen.add(url);
    found.push({ url, fileName });
  }
  return found;
}

async function downloadReportFile(url, fileName) {
  try {
    const response = await fetch(url, { credentials: "include", redirect: "follow" });
    if (!response.ok) return { ok: false, fileName };
    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const pdf = bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
    const zip = bytes.length > 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
    if (!pdf && !zip) return { ok: false, fileName };
    if (bytes.length > 8 * 1024 * 1024) return { ok: false, fileName, error: "The report file is too large." };
    return { ok: true, fileName, bytes: Array.from(bytes) };
  } catch {
    return { ok: false, fileName };
  }
}

function findReportLinks() {
  const wanted = [
    { id: "netradyne", test: /netradyne/i, label: "Netradyne" },
    { id: "lap-belt", test: /lap\s*belt/i, label: "No lap belt" },
    { id: "escalations", test: /escalat/i, label: "Escalations" },
    { id: "meal", test: /meal break|lunch break/i, label: "Meal breaks" },
    { id: "engine-off", test: /engine off/i, label: "Engine off" },
    { id: "fleet-execution", test: /fleet execution/i, label: "Fleet execution" },
    { id: "fleet-condition", test: /fleet condition|wear\s*&?\s*tear/i, label: "Fleet condition" },
    { id: "controllable-vans", test: /controllable van/i, label: "Controllable vans" },
  ];
  const found = [];

  for (const anchor of document.querySelectorAll("a")) {
    const label = (anchor.textContent || "").replace(/\s+/g, " ").trim();
    const url = anchor.href || "";
    if (!url.startsWith("https://logistics.amazon.com/")) continue;
    const haystack = `${label} ${url}`;
    for (const item of wanted) {
      if (!item.test.test(haystack) || found.some((row) => row.id === item.id)) continue;
      found.push({ id: item.id, url, label: label.slice(0, 80) || item.label });
    }
  }

  return found;
}

function walkRoots(root, visit) {
  visit(root);
  const nodes = root.querySelectorAll ? root.querySelectorAll("*") : [];
  for (const node of nodes) {
    if (node.shadowRoot) walkRoots(node.shadowRoot, visit);
  }
}

function controlLabel(control) {
  return `${control.getAttribute?.("aria-label") || ""} ${control.innerText || control.textContent || ""}`
    .replace(/\s+/g, " ")
    .trim();
}

function pageText() {
  const parts = [];
  if (document.body?.innerText) parts.push(document.body.innerText);
  walkRoots(document.body || document, (root) => {
    const shadow = root.shadowRoot;
    if (!shadow) return;
    const text = shadow.innerText || shadow.textContent || "";
    if (text.trim()) parts.push(text);
  });
  return parts.join("\n").replace(/\u00a0/g, " ").slice(0, 80000);
}

function reportNamesMatch(label, wanted) {
  const left = String(label || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!left || !wanted) return false;
  if (left === wanted) return true;
  return left.includes(wanted) || wanted.includes(left);
}

function clickReportName(name) {
  const wanted = String(name || "").replace(/\s+/g, " ").trim().toLowerCase();
  if (!wanted) return false;
  let found = null;
  walkRoots(document, (root) => {
    if (found || !root.querySelectorAll) return;
    for (const node of root.querySelectorAll("a, button, [role='link'], [role='button'], td, span, div, p")) {
      const label = (node.innerText || node.textContent || "").replace(/\s+/g, " ").trim();
      if (!reportNamesMatch(label, wanted)) continue;
      found = node;
      break;
    }
  });
  if (!found) return false;
  const clickable = found.closest?.("a, button, [role='link'], [role='button']") || found;
  clickable.click();
  return true;
}

function clickNamed(name) {
  const wanted = name.toLowerCase();
  let found = null;
  walkRoots(document, (root) => {
    if (found || !root.querySelectorAll) return;
    for (const control of root.querySelectorAll("button, a, [role='tab'], span")) {
      const label = (control.innerText || control.textContent || "").replace(/\s+/g, " ").trim();
      if (label.toLowerCase() === wanted) {
        found = control;
        break;
      }
    }
  });
  if (!found) return false;
  found.click();
  return true;
}

function chooseLargestPageSize() {
  let chosen = false;
  walkRoots(document, (root) => {
    if (chosen || !root.querySelectorAll) return;
    for (const select of root.querySelectorAll("select")) {
      const options = [...select.options]
        .map((option) => Number(option.value))
        .filter((value) => value >= 20);
      if (options.length === 0) continue;
      const max = String(Math.max(...options));
      select.value = max;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      chosen = true;
      break;
    }
  });
  return chosen;
}

function pagerGroupText(control) {
  let node = control.parentElement;
  for (let depth = 0; depth < 5 && node; depth += 1) {
    const text = (node.innerText || "").replace(/\s+/g, " ").trim();
    const numbers = text.match(/\b\d{1,2}\b/g) || [];
    if (numbers.length >= 3 && numbers.length <= 12) return text;
    node = node.parentElement;
  }
  return (control.parentElement?.innerText || "").replace(/\s+/g, " ");
}

function pagerButton(pageNumber) {
  const wanted = String(pageNumber);
  let found = null;
  walkRoots(document, (root) => {
    if (found || !root.querySelectorAll) return;
    for (const control of root.querySelectorAll("button, a, [role='button']")) {
      const label = (control.innerText || control.textContent || "").replace(/\s+/g, " ").trim();
      const named = controlLabel(control);
      const matches = label === wanted || new RegExp(`^page\\s+${wanted}$`, "i").test(named);
      if (!matches) continue;
      if (control.disabled || control.getAttribute("aria-disabled") === "true") continue;
      if (control.getAttribute("aria-current") === "page") continue;
      const groupText = pagerGroupText(control);
      const neighbor = String(pageNumber - 1);
      if (!new RegExp(`\\b${wanted}\\b`).test(groupText)) continue;
      if (pageNumber > 1 && !new RegExp(`\\b${neighbor}\\b`).test(groupText)) continue;
      found = control;
      break;
    }
  });
  return found;
}

async function openVehicleList() {
  clickNamed("My vehicles");
  await sleep(800);
  chooseLargestPageSize();
  await sleep(800);
  return { ok: true };
}

function findPerformanceDownload() {
  let found = null;
  walkRoots(document, (root) => {
    if (found || !root.querySelectorAll) return;
    for (const path of root.querySelectorAll("svg path")) {
      const drawing = path.getAttribute("d") || "";
      if (!drawing.includes("M6 11l4 4 4-4") && !drawing.includes("M5 13V1")) continue;
      found = path.closest("button, a") || path.parentElement;
      break;
    }
  });
  return found;
}

function perfBytesFromB64(bytesB64) {
  const binary = atob(bytesB64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return Array.from(bytes);
}

async function fetchPerformanceCsvFallback() {
  const links = [];
  walkRoots(document, (root) => {
    if (!root.querySelectorAll) return;
    for (const anchor of root.querySelectorAll("a[href]")) {
      const href = anchor.href || "";
      const name = (anchor.getAttribute("download") || href.split("/").pop() || "").trim();
      if (!href.startsWith("https://")) continue;
      if (!/\.csv(\?|$)/i.test(href) && !/\.csv$/i.test(name)) continue;
      links.push({ href, fileName: name || "performance.csv" });
    }
  });
  for (const link of links.slice(0, 4)) {
    try {
      const res = await chrome.runtime.sendMessage({ type: "OLOG_PERF_FETCH_URL", url: link.href });
      if (res?.ok && res.bytesB64) {
        return { fileName: link.fileName, bytes: perfBytesFromB64(res.bytesB64) };
      }
    } catch {
      /* try next link */
    }
  }
  return null;
}

async function capturePerformanceCsv() {
  const started = Date.now();
  let button = null;
  while (Date.now() - started < 35000) {
    button = findPerformanceDownload();
    if (button) break;
    await sleep(500);
  }
  if (!button) {
    const text = pageText();
    if (/no data|no records|nothing to show/i.test(text)) {
      const weekMatch = text.match(/Week\s+(\d{1,2})(?:,|\s|$)/i);
      const empty = "Delivery Associate,Reason\n";
      return {
        ok: true,
        fileName: "empty-performance.csv",
        bytes: Array.from(new TextEncoder().encode(empty)),
        week: weekMatch ? `Week ${Number(weekMatch[1])}` : null,
      };
    }
    return { ok: false, error: "Amazon did not show the weekly download." };
  }

  const captured = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(null);
    }, 45000);
    function onMessage(event) {
      if (event.source !== window || event.data?.source !== "OLOG_FLEET" || !event.data?.ok) return;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(event.data);
    }
    window.addEventListener("message", onMessage);
    window.postMessage({ source: "OLOG_FLEET_ARM" }, window.location.origin);
    button.click();
  });

  if (!captured?.bytes?.length) {
    const fallback = await fetchPerformanceCsvFallback();
    if (fallback?.bytes?.length) {
      const weekMatch = pageText().match(/Week\s+(\d{1,2})(?:,|\s|$)/i);
      return {
        ok: true,
        fileName: fallback.fileName || "performance.csv",
        bytes: fallback.bytes,
        week: weekMatch ? `Week ${Number(weekMatch[1])}` : null,
      };
    }
    return { ok: false, error: "Amazon did not hand over the weekly file." };
  }
  const weekMatch = pageText().match(/Week\s+(\d{1,2})(?:,|\s|$)/i);
  return {
    ok: true,
    fileName: captured.fileName || "performance.csv",
    bytes: captured.bytes,
    week: weekMatch ? `Week ${Number(weekMatch[1])}` : null,
  };
}

function findTodayRoutesDownload() {
  let found = null;
  walkRoots(document, (root) => {
    if (found || !root.querySelectorAll) return;
    for (const button of root.querySelectorAll("button, a")) {
      const described = `${button.getAttribute("aria-describedby") || ""} ${button.getAttribute("aria-label") || ""} ${button.getAttribute("title") || ""}`;
      if (/packages|all_packages/i.test(described)) continue;
      if (button.getAttribute("aria-describedby") === "download_button_tooltip") {
        found = button;
        break;
      }
    }
  });
  return found;
}

async function captureTodayRoutes() {
  const listed = await waitForRouteSummaries();
  if (listed.length === 0) {
    return { ok: false, error: "Amazon did not list today's routes." };
  }

  const started = Date.now();
  let button = null;
  while (Date.now() - started < 25000) {
    button = findTodayRoutesDownload();
    if (button) break;
    await sleep(500);
  }
  if (!button) return { ok: false, error: "Amazon did not show the routes download." };

  const captured = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(null);
    }, 45000);
    function onMessage(event) {
      if (event.source !== window || event.data?.source !== "OLOG_FLEET" || !event.data?.ok) return;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(event.data);
    }
    window.addEventListener("message", onMessage);
    window.postMessage({ source: "OLOG_FLEET_ARM" }, window.location.origin);
    button.click();
  });

  if (!captured?.bytes?.length) {
    return { ok: false, error: "Amazon did not hand over the routes file." };
  }
  const rawName = captured.fileName || "";
  const fileName =
    rawName && rawName !== "VehiclesData.xlsx" && rawName !== "VehiclesData.csv"
      ? rawName
      : "Routes_export.xlsx";
  return {
    ok: true,
    fileName,
    bytes: captured.bytes,
  };
}

function findFleetDownload() {
  let found = null;
  walkRoots(document, (root) => {
    if (found || !root.querySelectorAll) return;
    for (const path of root.querySelectorAll("svg path")) {
      const drawing = path.getAttribute("d") || "";
      if (!drawing.includes("M5 13V1")) continue;
      found = path.closest("button, a") || path.parentElement;
      break;
    }
  });
  return found;
}

let tabImportContext = null;

function stationCode() {
  return String(tabImportContext?.stationCode || "WNY2").trim().toUpperCase();
}

function stationTimezone() {
  return tabImportContext?.stationTimezone || "America/New_York";
}

function dspCode() {
  const code = String(tabImportContext?.dspCode || "").trim().toUpperCase();
  return code || "OLLG";
}

chrome.storage.local.get("ologImportContext", (stored) => {
  if (stored?.ologImportContext) tabImportContext = stored.ologImportContext;
});

async function readAmazonJson(url) {
  const response = await fetch(url, { credentials: "include" });
  const text = await response.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  return { ok: response.ok, status: response.status, body, text };
}

function hookedFleetVans() {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve([]);
    }, 2500);
    function onMessage(event) {
      if (event.source !== window || event.data?.source !== "OLOG_FLEET_VANS") return;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(Array.isArray(event.data.vans) ? event.data.vans : []);
    }
    window.addEventListener("message", onMessage);
    window.postMessage({ source: "OLOG_FLEET_VANS_QUERY" }, window.location.origin);
  });
}

function usableVans(vans) {
  const seen = new Set();
  const kept = [];
  for (const van of vans) {
    const vin = typeof van?.vin === "string" ? van.vin.trim().toUpperCase() : "";
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin) || seen.has(vin)) continue;
    const station = typeof van?.stationCode === "string" ? van.stationCode.trim().toUpperCase() : "";
    if (station && station !== stationCode()) continue;
    seen.add(vin);
    kept.push({
      vin,
      fleetType: typeof van?.fleetType === "string" ? van.fleetType : null,
    });
  }
  return kept;
}

async function vinsFromVehiclePages() {
  const found = [];
  let previous = "";
  for (let page = 1; page <= 8; page += 1) {
    const text = pageText();
    for (const vin of text.match(/\b[A-HJ-NPR-Z0-9]{17}\b/gi) || []) {
      const upper = vin.toUpperCase();
      if (!found.includes(upper)) found.push(upper);
    }
    previous = text;
    const next = pagerButton(page + 1);
    if (!next) break;
    next.click();
    const started = Date.now();
    while (Date.now() - started < 8000) {
      await sleep(400);
      if (pageText() !== previous) break;
    }
  }
  return found.map((vin) => ({ vin, fleetType: null }));
}

async function listFleetVans() {
  await openVehicleList();
  let vans = usableVans(await hookedFleetVans());
  if (vans.length === 0) {
    const current = location.href;
    location.hash = "";
    await sleep(400);
    location.hash = "#vehicles";
    await sleep(2500);
    if (location.href !== current && !/#vehicles/i.test(location.href)) {
      location.hash = "#vehicles";
    }
    await openVehicleList();
    vans = usableVans(await hookedFleetVans());
  }
  if (vans.length === 0) {
    const urls = [
      "https://logistics.amazon.com/fleet-management/api/vehicles",
      "https://logistics.amazon.com/api/vehicles",
    ];
    for (const url of urls) {
      const result = await readAmazonJson(url).catch(() => null);
      const vehicles = result?.body?.data?.vehicles;
      if (!Array.isArray(vehicles) || vehicles.length === 0) continue;
      vans = usableVans(
        vehicles.map((vehicle) => ({
          vin: vehicle?.vin,
          fleetType: vehicle?.vehicleType || vehicle?.type || vehicle?.fleetType || null,
          stationCode: vehicle?.serviceStation?.stationCode || null,
        }))
      );
      if (vans.length) break;
    }
  }
  if (vans.length === 0) vans = usableVans(await vinsFromVehiclePages());
  return vans;
}

function inspectionDate(ms) {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: stationTimezone(),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

async function fetchVanInspections(vin, fleetType) {
  const end = Date.now();
  const start = end - 14 * 24 * 60 * 60 * 1000;
  const url =
    "https://logistics.amazon.com/fleet-management/api/inspections/" +
    encodeURIComponent(vin) +
    "?filterList=&startTimestamp=" +
    start +
    "&endTimestamp=" +
    end;
  const result = await readAmazonJson(url);
  if (result.status === 401 || result.status === 403 || /sign in|login/i.test(result.text.slice(0, 400))) {
    return { ok: false, signedOut: true, items: [] };
  }
  const rows = Array.isArray(result.body?.data) ? result.body.data : Array.isArray(result.body) ? result.body : [];
  const items = [];
  for (const row of rows) {
    const type = String(row?.reportType || "").toUpperCase();
    const trip = type === "PRE_TRIP_DVIC" ? "Pre-trip" : type === "POST_TRIP_DVIC" ? "Post-trip" : null;
    if (!trip) continue;
    const startMs = Number(row.startDate);
    const endMs = Number(row.endDate);
    if (!Number.isFinite(startMs)) continue;
    const seconds =
      Number.isFinite(endMs) && endMs >= startMs ? Math.round((endMs - startMs) / 1000) : null;
    items.push({
      label: trip,
      detail: seconds == null ? null : `${seconds} sec`,
      driver: typeof row.reporterName === "string" ? row.reporterName.trim() || null : null,
      date: inspectionDate(startMs),
      fleetType: fleetType || null,
      seconds,
      van: vin,
    });
  }
  return { ok: result.ok, signedOut: false, items };
}

/** DriveIQ-aligned daily performance datasets (11 station + driver feeds). */
const DAILY_DATASETS = [
  {
    id: "da_dsp_station_daily_safety_oss_events_intraday",
    title: "Driver safety events",
    count: 7,
    params: ["station", "dsp", "dspId", "timeFrame", "from", "to", "dataSetId"],
  },
  {
    id: "da_dsp_station_daily_dsb_dnr_tba",
    title: "Driver DSB (daily)",
    count: 1,
    params: ["station", "dsp", "timeFrame", "from", "to", "dataSetId"],
  },
  {
    id: "da_dsp_daily_cdf_deep_dive",
    title: "Customer feedback (driver)",
    count: 1,
    params: ["station", "dsp", "timeFrame", "from", "to", "dataSetId"],
  },
  {
    id: "da_dsp_station_daily_supplemental_quality",
    title: "Driver quality",
    count: 7,
    params: ["station", "dsp", "timeFrame", "from", "to", "dataSetId"],
  },
  {
    id: "da_dsp_daily_rts",
    title: "Driver RTS",
    count: 7,
    params: ["station", "dsp", "timeFrame", "from", "to", "dataSetId"],
  },
  {
    id: "da_dsp_station_daily_dsb_dnr",
    title: "Driver DSB (2-day)",
    count: 2,
    params: ["timeFrame", "from", "to", "dsp", "station", "dataSetId"],
  },
  {
    id: "dsp_station_daily_safety_oss_intraday",
    title: "On-road safety",
    count: 7,
    window: "backward",
    params: ["station", "dsp", "dspId", "timeFrame", "from", "to", "dataSetId"],
  },
  {
    id: "dsp_daily_supplemental_quality",
    title: "Quality",
    count: 7,
    window: "backward",
    params: ["station", "dsp", "timeFrame", "from", "to", "dataSetId"],
  },
  {
    id: "dsp_daily_rts",
    title: "Returned to station",
    count: 7,
    window: "backward",
    params: ["station", "dsp", "timeFrame", "from", "to", "dataSetId"],
  },
  {
    id: "dsp_daily_cdf",
    title: "Customer delivery feedback",
    count: 7,
    window: "backward",
    params: ["station", "dsp", "timeFrame", "from", "to", "program", "dataSetId"],
  },
  {
    id: "dsp_daily_psb",
    title: "Pickup success",
    count: 7,
    window: "backward",
    params: ["station", "dsp", "timeFrame", "from", "to", "dataSetId"],
  },
  {
    id: "dsp_station_daily_dsb_dnr",
    title: "Delivery success",
    count: 7,
    window: "backward",
    params: ["timeFrame", "from", "to", "dsp", "station", "dataSetId"],
  },
];

function stationToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: stationTimezone(),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function shiftDateKey(dateKey, days) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function windowForDataset(dataset, today) {
  const count = Number(dataset.count) > 0 ? Number(dataset.count) : 7;
  if (dataset.window === "backward") {
    return { from: shiftDateKey(today, -(count - 1)), to: today };
  }
  return { from: shiftDateKey(today, -(count - 1)), to: today };
}

function dailyParam(name, dataset, window) {
  if (name === "station") return stationCode();
  if (name === "dsp") return dspCode();
  if (name === "dspId") {
    const fromSettings = String(tabImportContext?.companyId || "").trim();
    return fromSettings || "2d89900f-74e3-4910-9327-0b46b1340074";
  }
  if (name === "program") return "AMZL";
  if (name === "timeFrame") return "Daily";
  if (name === "from") return window.from;
  if (name === "to") return window.to;
  if (name === "dataSetId") return dataset.id;
  return "";
}

function parseDailyRows(body, dataSetId) {
  const rows = body?.tableData?.[dataSetId]?.rows;
  if (!Array.isArray(rows)) return [];
  const parsed = [];
  for (const raw of rows) {
    let row = raw;
    if (typeof raw === "string") {
      try {
        row = JSON.parse(raw);
      } catch {
        continue;
      }
    }
    if (row && typeof row === "object" && !Array.isArray(row)) parsed.push(row);
  }
  return parsed;
}

function rowDate(row) {
  const value = row.data_date || row.date || row.local_date || row.delivery_date || "";
  return typeof value === "string" ? value.slice(0, 10) : "";
}

function skipDailyKey(key) {
  return /name|driver|transporter|email|phone|vin|employee|associate|da_id|person/i.test(key);
}

function formatDailyValue(value) {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string" && value.trim() && value.length <= 40 && !/^[0-9a-f-]{20,}$/i.test(value)) {
    return value.trim();
  }
  return null;
}

function linesFromDailyRow(title, row) {
  const lines = [title];
  for (const [key, value] of Object.entries(row)) {
    if (skipDailyKey(key) || /date|station|dsp|program|country/i.test(key)) continue;
    const shown = formatDailyValue(value);
    if (shown == null) continue;
    const label = key.replace(/_/g, " ");
    lines.push(`${label}: ${shown}`);
  }
  return lines;
}

function sumRouteTargets(body) {
  const totals = {};
  const data = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
  for (const entry of data) {
    const weeks = entry?.weekToCapacityMap;
    if (!weeks || typeof weeks !== "object") continue;
    for (const week of Object.values(weeks)) {
      const dates = week?.dateToCapacityMap;
      if (!dates || typeof dates !== "object") continue;
      for (const [date, cell] of Object.entries(dates)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        const count = Number(cell?.routeCount);
        if (!Number.isFinite(count)) continue;
        totals[date] = (totals[date] || 0) + Math.round(count);
      }
    }
  }
  return totals;
}

async function captureRouteTargets(options = {}) {
  const stations = await readAmazonJson("https://logistics.amazon.com/capacity-commitments/api/stations");
  if (stations.status === 401 || stations.status === 403 || /sign in|login/i.test(stations.text.slice(0, 400))) {
    return { ok: false, signedOut: true };
  }
  const list = Array.isArray(stations.body)
    ? stations.body
    : Array.isArray(stations.body?.stations)
      ? stations.body.stations
      : Array.isArray(stations.body?.data)
        ? stations.body.data
        : [];
  const wanted = Array.isArray(options.stationCodes) && options.stationCodes.length
    ? options.stationCodes.map((code) => String(code || "").trim().toUpperCase()).filter(Boolean)
    : [stationCode()];

  const sections = ["Route targets"];
  let anySaved = false;

  for (const code of wanted) {
    const station = list.find((row) => String(row?.defaultStationCode || "").trim().toUpperCase() === code);
    const said = station?.serviceAreaID || station?.serviceAreaId;
    if (!said) {
      sections.push(`${code}: station not found in Amazon capacity list.`);
      continue;
    }
    const capacity = await readAmazonJson(
      "https://logistics.amazon.com/capacity-commitments/api/committed-capacity?serviceAreaId=" +
        encodeURIComponent(said) +
        "&durationFrom=0&durationTo=13"
    );
    if (capacity.status === 401 || capacity.status === 403) return { ok: false, signedOut: true };
    const totals = sumRouteTargets(capacity.body);
    const dates = Object.keys(totals).sort();
    if (dates.length === 0) {
      sections.push(`${code}: Amazon returned no route targets.`);
      continue;
    }
    sections.push(`${code}:`);
    sections.push(...dates.map((date) => `  ${date} ${totals[date]}`));
    anySaved = true;
    await sleep(300);
  }

  if (!anySaved) return { ok: false, signedOut: false };
  return {
    ok: true,
    payload: {
      sourceUrl: "https://logistics.amazon.com/capacity-commitments",
      pageTitle: "Route targets",
      rawText: sections.join("\n").slice(0, 80000),
    },
  };
}

async function captureDailyPerformance() {
  const today = stationToday();
  const sections = ["Daily performance", `Station ${stationCode()}`, `Showing data for ${today}`];
  let saved = 0;

  try {
    await fetch("https://logistics.amazon.com/performance/api/v1/getPageConfig", { credentials: "include" });
  } catch {
    /* verify is optional */
  }

  for (const dataset of DAILY_DATASETS) {
    const window = windowForDataset(dataset, today);
    const parts = dataset.params.map((name) => `${encodeURIComponent(name)}=${encodeURIComponent(dailyParam(name, dataset, window))}`);
    const url = `https://logistics.amazon.com/performance/api/v1/getData?${parts.join("&")}`;
    const result = await readAmazonJson(url).catch(() => null);
    if (result?.status === 401 || result?.status === 403) {
      return { ok: false, signedOut: true };
    }
    const rows = parseDailyRows(result?.body, dataset.id);
    const row =
      rows.find((item) => rowDate(item) === today) ||
      rows.slice().sort((a, b) => rowDate(b).localeCompare(rowDate(a)))[0] ||
      null;
    if (!row) {
      sections.push(`${dataset.title}: no row yet`);
      continue;
    }
    sections.push(...linesFromDailyRow(dataset.title, row));
    saved += 1;
    await sleep(350);
  }

  if (saved === 0) return { ok: false, signedOut: false };
  return {
    ok: true,
    payload: {
      sourceUrl: "https://logistics.amazon.com/performance",
      pageTitle: "Daily performance",
      rawText: sections.join("\n").slice(0, 80000),
    },
  };
}

async function verifyAmazonSessionForOlog(expected = {}) {
  const ctx = await readAmazonJson("https://logistics.amazon.com/companion/platform/api/context");
  if (ctx.status === 401 || ctx.status === 403) return { ok: false, signedOut: true };
  const user = ctx.body?.user;
  const dspCode = String(user?.dspShortCode || "")
    .trim()
    .toUpperCase();
  const providerId = String(user?.dspId || "")
    .trim()
    .toLowerCase();
  const expectedDsp = String(expected.expectedDsp || "").trim().toUpperCase();
  const expectedCompanyId = String(expected.expectedCompanyId || "").trim().toLowerCase();
  if (expectedDsp && dspCode && dspCode !== expectedDsp) {
    return {
      ok: false,
      error: `Amazon DSP is ${dspCode} but OLOG expects ${expectedDsp}.`,
    };
  }
  if (expectedCompanyId && providerId && providerId !== expectedCompanyId) {
    return { ok: false, error: "Amazon company id does not match OLOG Settings → Company → Amazon." };
  }
  return { ok: true, dspCode, providerId };
}

const FALLBACK_SERVICE_AREA_ID = "f179c46f-89ce-4e5e-946c-450eca850919";

async function resolveServiceAreaId() {
  const stations = await readAmazonJson("https://logistics.amazon.com/capacity-commitments/api/stations");
  if (stations.status === 401 || stations.status === 403) return null;
  const list = Array.isArray(stations.body)
    ? stations.body
    : Array.isArray(stations.body?.stations)
      ? stations.body.stations
      : Array.isArray(stations.body?.data)
        ? stations.body.data
        : [];
  const station = list.find(
    (row) => String(row?.defaultStationCode || "").trim().toUpperCase() === stationCode()
  );
  const said = station?.serviceAreaID || station?.serviceAreaId;
  if (typeof said === "string" && said.trim()) return said.trim();
  const fleetStations = await readAmazonJson(
    "https://logistics.amazon.com/fleet-management/api/add-vehicle-form-schema-data?attributes=serviceStations"
  );
  const fleetList = fleetStations.body?.data?.serviceStations;
  const fleetStation = Array.isArray(fleetList)
    ? fleetList.find((row) => String(row?.stationCode || "").trim().toUpperCase() === stationCode())
    : null;
  const fleetSaid = fleetStation?.serviceAreaId;
  return typeof fleetSaid === "string" && fleetSaid.trim() ? fleetSaid.trim() : FALLBACK_SERVICE_AREA_ID;
}

function askHook(query, reply, timeoutMs) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(null);
    }, timeoutMs);
    function onMessage(event) {
      if (event.source !== window || event.data?.source !== reply) return;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(event.data);
    }
    window.addEventListener("message", onMessage);
    window.postMessage({ source: query }, window.location.origin);
  });
}

function amazonBreakMinutes(route) {
  const seconds = Number(route?.totalBreaksDurationSecs);
  if (Number.isFinite(seconds) && seconds > 0) return Math.round(seconds / 60);
  const breaks = Array.isArray(route?.breaks) ? route.breaks : [];
  let total = 0;
  for (const item of breaks) {
    const start = Number(item?.startTime ?? item?.start);
    const end = Number(item?.endTime ?? item?.end);
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
      total += end - start > 100000 ? (end - start) / 60000 : (end - start) / 60;
    }
  }
  return total > 0 ? Math.round(total) : null;
}

function longestScanGapMinutes(details) {
  const stops = details?.rmsRouteDetails?.stops;
  if (!Array.isArray(stops)) return null;
  const times = [];
  for (const stop of stops) {
    const tasks = Array.isArray(stop?.tasks) ? stop.tasks : [];
    for (const task of tasks) {
      const seconds = Number(task?.actualExecutionTime);
      if (Number.isFinite(seconds) && seconds > 0) times.push(seconds * 1000);
    }
  }
  times.sort((a, b) => a - b);
  if (times.length < 2) return null;
  let longest = 0;
  for (let index = 1; index < times.length; index += 1) {
    longest = Math.max(longest, times[index] - times[index - 1]);
  }
  return longest > 0 ? Math.round(longest / 60000) : null;
}

async function waitForItinerarySummaries() {
  const started = Date.now();
  while (Date.now() - started < 45000) {
    const captured = await askHook("OLOG_ITINERARY_SUMMARIES_QUERY", "OLOG_ITINERARY_SUMMARIES", 1500);
    const rows = captured?.body?.itinerarySummaries;
    if (Array.isArray(rows) && rows.length > 0) return rows.length;
    await sleep(1000);
  }
  return 0;
}

async function captureTodayItineraries() {
  const count = await waitForItinerarySummaries();
  if (count === 0 && !/planned departure|stops/i.test(pageText())) {
    return { ok: false, error: "Amazon did not list today's itineraries." };
  }

  const started = Date.now();
  let button = null;
  while (Date.now() - started < 25000) {
    button = findTodayRoutesDownload();
    if (button) break;
    await sleep(500);
  }
  if (!button) return { ok: false, error: "Amazon did not show the itineraries download." };

  const captured = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(null);
    }, 45000);
    function onMessage(event) {
      if (event.source !== window || event.data?.source !== "OLOG_FLEET" || !event.data?.ok) return;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(event.data);
    }
    window.addEventListener("message", onMessage);
    window.postMessage({ source: "OLOG_FLEET_ARM" }, window.location.origin);
    button.click();
  });

  if (!captured?.bytes?.length) {
    return { ok: false, error: "Amazon did not hand over the itineraries file." };
  }
  const rawName = captured.fileName || "";
  const fileName =
    rawName && rawName !== "VehiclesData.xlsx" && rawName !== "VehiclesData.csv" && rawName !== "Routes_export.xlsx"
      ? rawName
      : "Itineraries_export.xlsx";
  return {
    ok: true,
    fileName,
    bytes: captured.bytes,
  };
}

async function waitForRouteSummaries() {
  const started = Date.now();
  while (Date.now() - started < 45000) {
    const captured = await askHook("OLOG_ROUTE_SUMMARIES_QUERY", "OLOG_ROUTE_SUMMARIES", 1500);
    const routes = captured?.body?.rmsRouteSummaries;
    if (Array.isArray(routes) && routes.length > 0) {
      return routes
        .map((route) => ({
          routeId: typeof route?.routeId === "string" ? route.routeId : "",
          routeCode: typeof route?.routeCode === "string" ? route.routeCode : "",
          amazonMealMinutes: amazonBreakMinutes(route),
        }))
        .filter((route) => route.routeId);
    }
    await sleep(1000);
  }
  return [];
}

async function waitForRouteGap(routeId) {
  const started = Date.now();
  while (Date.now() - started < 45000) {
    const captured = await askHook("OLOG_ROUTE_DETAILS_QUERY", "OLOG_ROUTE_DETAILS", 1500);
    if (captured?.body && (!captured.routeId || captured.routeId === routeId)) {
      return longestScanGapMinutes(captured.body);
    }
    await sleep(1000);
  }
  return null;
}

function amazonWeek(now, weeksAgo) {
  const sun = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - 7 * (weeksAgo || 0));
  const sat = new Date(sun.getFullYear(), sun.getMonth(), sun.getDate() + 6);
  const year = sat.getFullYear();
  const jan1 = new Date(year, 0, 1);
  const week1 = new Date(year, 0, 1 - jan1.getDay());
  const weekNo = Math.round((sun - week1) / (7 * 86400000)) + 1;
  const weekStart = `${sun.getFullYear()}-${String(sun.getMonth() + 1).padStart(2, "0")}-${String(sun.getDate()).padStart(2, "0")}`;
  return { year, weekNo, weekStart };
}

function wholeCount(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

function mapAfsSummary(json, week) {
  const classes = json && typeof json === "object" ? Object.values(json).filter((row) => row && typeof row === "object") : [];
  if (classes.length === 0) return null;
  function sum(blockName, field) {
    let total = 0;
    for (const row of classes) {
      const block = blockName ? row[blockName] : row;
      const value = wholeCount(block && block[field]);
      if (value == null) return null;
      total += value;
    }
    return total;
  }
  return {
    weekStart: week.weekStart,
    weekNo: week.weekNo,
    efr: sum(null, "totalAFS"),
    base: sum("plannedAFSSummary", "plannedVehicles"),
    allowance: sum("allowanceAFSSummary", "allowanceAFS"),
    supplemental: sum("supplementalAFSSummary", "supplementalAFS"),
    weeklyMaxBranded: sum("plannedAFSSummary", "maxWeeklyBrandedVehicles"),
    plannedVehicles: sum("plannedAFSSummary", "plannedVehicles"),
    operableBranded: sum("supplementalAFSSummary", "operableBrandedVehicles"),
    maxWeeklyRoutes: sum("supplementalAFSSummary", "maxWeeklyExecutedRoutes"),
    eligibleForEfr: sum("supplementalAFSSummary", "afsEligibleVehicles"),
    efrReported: sum(null, "totalAFS"),
  };
}

async function captureFleetEfr() {
  const stations = await readAmazonJson(
    "https://logistics.amazon.com/fleet-management/api/add-vehicle-form-schema-data?attributes=serviceStations"
  );
  if (stations.status === 401 || stations.status === 403) return { ok: false, signedOut: true };
  const list = stations.body?.data?.serviceStations;
  const station = Array.isArray(list)
    ? list.find((row) => String(row?.stationCode || "").trim().toUpperCase() === stationCode())
    : null;
  const said = station?.serviceAreaId;
  if (!said) return { ok: false, signedOut: false };
  const week = amazonWeek(new Date(), 0);
  const summary = await readAmazonJson(
    "https://logistics.amazon.com/fleet-management/api/afs-summary?year=" +
      encodeURIComponent(week.year) +
      "&weekNo=" +
      encodeURIComponent(week.weekNo) +
      "&serviceAreaId=" +
      encodeURIComponent(said)
  );
  if (summary.status === 401 || summary.status === 403) return { ok: false, signedOut: true };
  const mapped = mapAfsSummary(summary.body, week);
  if (!mapped) return { ok: false, signedOut: false };
  return { ok: true, week: mapped };
}

async function captureFleetRoster() {
  await openVehicleList();
  const started = Date.now();
  let button = null;
  while (Date.now() - started < 35000) {
    button = findFleetDownload();
    if (button && document.querySelector("table")) break;
    await sleep(500);
  }
  if (!button) return { ok: false, error: "Amazon did not show the van roster download." };

  const captured = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(null);
    }, 45000);
    function onMessage(event) {
      if (event.source !== window || event.data?.source !== "OLOG_FLEET" || !event.data?.ok) return;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(event.data);
    }
    window.addEventListener("message", onMessage);
    window.postMessage({ source: "OLOG_FLEET_ARM" }, window.location.origin);
    button.click();
  });

  if (!captured?.bytes?.length) {
    return { ok: false, error: "Amazon did not hand over the van roster file." };
  }
  return {
    ok: true,
    fileName: captured.fileName || "VehiclesData.xlsx",
    bytes: captured.bytes,
  };
}

async function collectFleetPages() {
  await openVehicleList();
  const chunks = [];
  let previous = "";
  for (let page = 1; page <= 8; page += 1) {
    const text = pageText();
    if (text && text !== previous) {
      chunks.push(text.slice(0, 20000));
      previous = text;
    }
    const next = pagerButton(page + 1);
    if (!next) break;
    next.click();
    const started = Date.now();
    while (Date.now() - started < 8000) {
      await sleep(400);
      if (pageText() !== previous) break;
    }
  }

  return collectAmazonPagePayloadFrom(chunks.join("\n").slice(0, 80000));
}

function findItineraryLink() {
  let found = null;
  walkRoots(document, (root) => {
    if (found || !root.querySelectorAll) return;
    for (const anchor of root.querySelectorAll("a, [role='link']")) {
      const label = (anchor.innerText || anchor.textContent || "").replace(/\s+/g, " ").trim();
      const raw = anchor.href || anchor.getAttribute?.("href") || "";
      if (!raw || raw.startsWith("javascript:")) continue;
      const url = raw.startsWith("http") ? raw : new URL(raw, location.origin).href;
      if (!url.startsWith("https://logistics.amazon.com/")) continue;
      if (/itinerar/i.test(`${label} ${url}`)) {
        found = url;
        break;
      }
    }
  });
  return found;
}

function collectAmazonPagePayloadFrom(rawText) {
  return {
    sourceUrl: location.href,
    pageTitle: document.title || "Amazon Logistics",
    rawText,
  };
}

function findDvicWorkbookLink() {
  const seen = new Set();
  const found = [];

  for (const anchor of document.querySelectorAll("a")) {
    const label = (anchor.textContent || "").replace(/\s+/g, " ").trim();
    const url = anchor.href || "";
    const haystack = `${label} ${url}`;
    if (!/dvic/i.test(haystack) || !/\.xlsx/i.test(haystack)) continue;
    if (!url.startsWith("http")) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    const fileName = /\.xlsx/i.test(label)
      ? label
      : decodeURIComponent(url.split("/").pop().split("?")[0] || "dvic.xlsx");
    found.push({ url, fileName });
  }

  found.sort((a, b) => dvicStamp(b.fileName) - dvicStamp(a.fileName) || dvicStamp(b.url) - dvicStamp(a.url));
  return found[0] ?? null;
}

async function downloadDvicWorkbook() {
  const link = findDvicWorkbookLink();
  if (!link) {
    return { ok: false, found: false };
  }

  try {
    const response = await fetch(link.url, { credentials: "include", redirect: "follow" });
    if (!response.ok) {
      return { ok: false, found: true, url: link.url, fileName: link.fileName };
    }
    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
      return { ok: false, found: true, url: link.url, fileName: link.fileName };
    }
    if (bytes.length > 8 * 1024 * 1024) {
      return { ok: false, found: true, error: "The DVIC file is too large." };
    }
    return {
      ok: true,
      found: true,
      fileName: link.fileName.toLowerCase().endsWith(".xlsx") ? link.fileName : `${link.fileName}.xlsx`,
      bytes: Array.from(bytes),
    };
  } catch {
    return { ok: false, found: true, url: link.url, fileName: link.fileName };
  }
}

function collectAmazonPagePayload() {
  const rawText = pageText();

  return {
    sourceUrl: location.href,
    pageTitle: document.title || "Amazon Logistics",
    rawText,
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const type = message?.type;
  if (type === "OLOG_SET_IMPORT_CONTEXT") {
    tabImportContext = message.context || null;
    sendResponse({ ok: true });
    return true;
  }

  if (type === "OLOG_RESOLVE_SERVICE_AREA") {
    resolveServiceAreaId()
      .then((serviceAreaId) => sendResponse({ ok: Boolean(serviceAreaId), serviceAreaId }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (type === "OLOG_FIND_DVIC_LINK" || type === "OLOG_FIND_DVIC_LINKS") {
    const links = findDvicWorkbookLinks();
    sendResponse(links.length ? { found: true, links, url: links[0].url, fileName: links[0].fileName } : { found: false, links: [] });
    return true;
  }

  if (type === "OLOG_FIND_REPORT_LINKS") {
    sendResponse({ links: findReportLinks() });
    return true;
  }

  if (type === "OLOG_LIST_REPORTS") {
    sendResponse({ reports: listSupplementaryReports(), files: listReportFiles() });
    return true;
  }

  if (type === "OLOG_OPEN_REPORT") {
    sendResponse({ ok: clickReportName(String(message.name || "")) });
    return true;
  }

  if (type === "OLOG_DOWNLOAD_REPORT_FILE") {
    downloadReportFile(String(message.url || ""), String(message.fileName || "report"))
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (type === "OLOG_OPEN_VEHICLE_LIST") {
    openVehicleList()
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (type === "OLOG_OPEN_BREAKS") {
    clickNamed("Breaks");
    sendResponse({ ok: true });
    return true;
  }

  if (type === "OLOG_FIND_ITINERARY_LINK") {
    const url = findItineraryLink();
    sendResponse(url ? { found: true, url } : { found: false });
    return true;
  }

  if (type === "OLOG_WAIT_ROUTE_SUMMARIES") {
    waitForRouteSummaries()
      .then((routes) => sendResponse({ ok: routes.length > 0, routes }))
      .catch(() => sendResponse({ ok: false, routes: [] }));
    return true;
  }

  if (type === "OLOG_WAIT_ROUTE_GAP") {
    waitForRouteGap(String(message.routeId || ""))
      .then((mealGapMinutes) => sendResponse({ ok: mealGapMinutes != null, mealGapMinutes }))
      .catch(() => sendResponse({ ok: false, mealGapMinutes: null }));
    return true;
  }

  if (type === "OLOG_CAPTURE_DEMAND") {
    captureRouteTargets({ stationCodes: message.stationCodes })
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, signedOut: false }));
    return true;
  }

  if (type === "OLOG_VERIFY_AMAZON_SESSION") {
    verifyAmazonSessionForOlog({
      expectedDsp: message.expectedDsp,
      expectedCompanyId: message.expectedCompanyId,
    })
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, error: "Could not verify Amazon login." }));
    return true;
  }

  if (type === "OLOG_CAPTURE_DAILY") {
    captureDailyPerformance()
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, signedOut: false }));
    return true;
  }

  if (type === "OLOG_LIST_FLEET_VANS") {
    listFleetVans()
      .then((vans) => sendResponse({ ok: true, vans }))
      .catch(() => sendResponse({ ok: false, vans: [] }));
    return true;
  }

  if (type === "OLOG_FETCH_VAN_DVIC") {
    fetchVanInspections(String(message.vin || ""), message.fleetType || null)
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ ok: false, signedOut: false, items: [] }));
    return true;
  }

  if (type === "OLOG_CAPTURE_PERFORMANCE_CSV") {
    capturePerformanceCsv()
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, error: "Could not download the weekly performance file." }));
    return true;
  }

  if (type === "OLOG_CAPTURE_TODAY_ITINERARIES") {
    captureTodayItineraries()
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, error: "Could not download today's itineraries." }));
    return true;
  }

  if (type === "OLOG_CAPTURE_TODAY_ROUTES") {
    captureTodayRoutes()
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, error: "Could not download today's routes." }));
    return true;
  }

  if (type === "OLOG_CAPTURE_FLEET") {
    captureFleetRoster()
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, error: "Could not download the van roster." }));
    return true;
  }

  if (type === "OLOG_CAPTURE_FLEET_EFR") {
    captureFleetEfr()
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, signedOut: false }));
    return true;
  }

  if (type === "OLOG_COLLECT_FLEET_PAGES") {
    collectFleetPages()
      .then((payload) => sendResponse({ ok: true, payload }))
      .catch((error) => {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Could not read the van list.",
        });
      });
    return true;
  }

  if (type === "OLOG_DOWNLOAD_DVIC_FILE") {
    downloadDvicWorkbook()
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          ok: false,
          found: true,
          error: error instanceof Error ? error.message : "Could not download the DVIC file.",
        });
      });
    return true;
  }

  if (type !== "OLOG_COLLECT_AMAZON_PAGE" && type !== "OLOG_COLLECT_AMAZON_PERFORMANCE") {
    return;
  }

  try {
    sendResponse({ ok: true, payload: collectAmazonPagePayload() });
  } catch (error) {
    sendResponse({
      ok: false,
      error: error instanceof Error ? error.message : "Could not read this page.",
    });
  }

  return true;
});
