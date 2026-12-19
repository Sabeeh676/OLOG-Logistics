import {
  ExpiredSignInError,
  fingerprint,
  fetchTodayRouteCodes,
  postAmazonPage,
  postDvicFile,
  postDvicTimes,
  postFleetEfr,
  postFleetFile,
  postItinerariesFile,
  postPerformanceFile,
  postReportFile,
  postRoutesFile,
} from "./sync.js";

const PERIOD_ALARM = "olog-amazon-sync";
const SOON_ALARM = "olog-amazon-sync-soon";
const PAGE_WAIT_MS = 25000;
const REPORT_WAIT_MS = 45000;

const KNOWN_REPORTS = [
  {
    id: "safety",
    label: "Safety",
    url: "https://logistics.amazon.com/performance?pageId=dsp_safety",
  },
  {
    id: "quality",
    label: "Quality",
    url: "https://logistics.amazon.com/performance?pageId=dsp_quality",
  },
  {
    id: "fleet-execution",
    label: "Fleet execution",
    url: "https://logistics.amazon.com/performance?navMenuVariant=external&pageId=dsp_supp_reports&dashboardId=b71b21f2-d8ce-42d6-b4d2-e931f9476238",
  },
  {
    id: "fleet-condition",
    label: "Fleet condition",
    url: "https://logistics.amazon.com/performance?navMenuVariant=external&pageId=dsp_supp_reports&dashboardId=c343ffd6-7895-48ce-8c06-afa0173fec38",
  },
  {
    id: "controllable-vans",
    label: "Controllable vans",
    url: "https://logistics.amazon.com/performance?navMenuVariant=external&pageId=dsp_supp_reports&dashboardId=37dff4a0-82d3-4c3a-adad-5842c2232063",
  },
  {
    id: "engine-off",
    label: "Engine off",
    url: "https://logistics.amazon.com/performance?navMenuVariant=external&pageId=dsp_supp_reports&dashboardId=7cf542ed-3df6-4cba-9fce-c7184b28785d",
  },
];

const TARGETS = [
  {
    id: "performance",
    label: "Weekly performance",
    urls: ["https://logistics.amazon.com/performance"],
    ready: (text) => /overall standing/i.test(text),
  },
  {
    id: "daily",
    label: "Daily performance",
    dailyApi: true,
    urls: [
      "https://logistics.amazon.com/dspconsolelev2",
      "https://logistics.amazon.com/home",
    ],
    waitMs: 45000,
    ready: (text) =>
      /itineraries/i.test(text) &&
      /work summary|on-road safety|delivery completion rate|capacity planning/i.test(text),
  },
  {
    id: "demand",
    label: "Route targets",
    demand: true,
  },
  {
    id: "routes",
    label: "Routes",
    urls: ["https://logistics.amazon.com/scheduling/planning"],
    ready: (text) =>
      /scheduled routes|total assigned routes/i.test(text) &&
      /\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat),\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\b/i.test(
        text
      ),
  },
  {
    id: "today-routes",
    label: "Today routes",
    todayRoutes: true,
  },
  {
    id: "today-itineraries",
    label: "Today itineraries",
    todayItineraries: true,
  },
  {
    id: "vans",
    label: "Vans",
    urls: ["https://logistics.amazon.com/fleet-management"],
    ready: (text) => /registered vehicles|vehicle health|operational|my vehicles/i.test(text),
  },
  {
    id: "van-list",
    label: "Van list",
    urls: ["https://logistics.amazon.com/fleet-management#vehicles"],
    fleetList: true,
  },
  {
    id: "dvic",
    label: "Inspection times",
    urls: [
      "https://logistics.amazon.com/performance?navMenuVariant=external&pageId=dsp_supp_reports",
    ],
    dvic: true,
  },
  {
    id: "dvic-vans",
    label: "DVIC by van",
    dvicVans: true,
  },
  {
    id: "invoices",
    label: "Invoices",
    urls: ["https://logistics.amazon.com/flexpayments/invoices?navMenuVariant=external"],
    ready: (text) => /invoice|no access|not authorized|request access/i.test(text),
  },
  {
    id: "rate-card",
    label: "Rate card",
    urls: ["https://logistics.amazon.com/flexpayments/rates/external"],
    urlIncludes: /flexpayments\/rates/i,
    ready: (text) => /no access|not authorized|request access|rate card|per package|service type/i.test(text),
  },
];

function onTargetUrl(target, url) {
  if (!target?.urlIncludes) return true;
  return target.urlIncludes.test(String(url || ""));
}

function isChromeLine(line) {
  return /site terms|privacy notice|all rights reserved|copyright|©|showing reports for/i.test(line);
}

function reportBody(text) {
  return String(text || "")
    .split(/\n/)
    .map((line) => line.trim())
    .filter((line) => line && !isChromeLine(line) && !/^\d{1,3}$/.test(line))
    .join("\n");
}

function isReportList(text) {
  const raw = String(text || "");
  if (/supplementary performance reports/i.test(raw) && /date of creation/i.test(raw)) return true;
  if (/showing reports for week/i.test(raw) && /dispute data/i.test(raw)) return true;
  return false;
}

function reportReady(text) {
  if (isReportList(text)) return false;
  const body = reportBody(text);
  if (/showing reports for week/i.test(text) && !/(fantastic|great|fair|poor|dpmo|%\s|operable|controllable)/i.test(body)) {
    return false;
  }
  if (body.length < 400 && /site terms|privacy notice/i.test(text)) return false;
  if (/no data/i.test(body) && body.length > 30) return true;
  return body.length > 80 && /\d/.test(body);
}

let running = false;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function looksSignedOut(text, url) {
  const href = String(url || "");
  const head = String(text || "").slice(0, 1500);
  return /\/ap\/signin/i.test(href) || /sign in to your amazon account/i.test(head);
}

async function writeStatus(patch) {
  const stored = await chrome.storage.local.get("syncStatus");
  const current = stored.syncStatus || {};
  await chrome.storage.local.set({
    syncStatus: {
      ...current,
      ...patch,
    },
  });
}

async function messageTab(tabId, type, extra = {}) {
  const message = { type, ...extra };
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"],
    });
    return chrome.tabs.sendMessage(tabId, message);
  }
}

async function settle(tabId) {
  const current = await chrome.tabs.get(tabId).catch(() => null);
  if (current && current.status !== "complete") {
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        chrome.tabs.onUpdated.removeListener(onUpdated);
        resolve();
      }, 20000);
      function onUpdated(id, info) {
        if (id !== tabId || info.status !== "complete") return;
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        resolve();
      }
      chrome.tabs.onUpdated.addListener(onUpdated);
    });
  }
  await sleep(2000);
}

async function navigate(state, url) {
  if (!state.tabId) {
    const created = await chrome.tabs.create({ url, active: false });
    state.tabId = created.id;
    await chrome.storage.local.set({ syncTabId: created.id });
    await settle(created.id);
    return;
  }
  const tab = await chrome.tabs.get(state.tabId);
  if (tab.url !== url) {
    await chrome.tabs.update(state.tabId, { url });
    await settle(state.tabId);
  }
}

async function readOpenPage(target, ownedTabId) {
  const tabs = await chrome.tabs.query({ url: "https://logistics.amazon.com/*" });
  for (const tab of tabs) {
    if (!tab.id || tab.id === ownedTabId) continue;
    if (target.dvic) {
      const link = await messageTab(tab.id, "OLOG_FIND_DVIC_LINKS").catch(() => null);
      if (link?.found && link.links?.length) return { links: link.links };
      continue;
    }
    const response = await messageTab(tab.id, "OLOG_COLLECT_AMAZON_PAGE").catch(() => null);
    const text = response?.payload?.rawText || "";
    const url = response?.payload?.sourceUrl || "";
    if (response?.ok && onTargetUrl(target, url) && target.ready(text)) return { payload: response.payload };
  }
  return null;
}

async function readOwnedPage(tabId, target) {
  const started = Date.now();
  let sawSignIn = false;
  while (Date.now() - started < (target.waitMs || PAGE_WAIT_MS)) {
    if (target.dvic) {
      const link = await messageTab(tabId, "OLOG_FIND_DVIC_LINKS").catch(() => null);
      if (link?.found && link.links?.length) return { links: link.links };
    }
    const response = await messageTab(tabId, "OLOG_COLLECT_AMAZON_PAGE").catch(() => null);
    const text = response?.payload?.rawText || "";
    const url = response?.payload?.sourceUrl || "";
    if (response?.ok && looksSignedOut(text, url)) sawSignIn = true;
    if (!target.dvic && response?.ok && onTargetUrl(target, url) && target.ready(text)) {
      return { payload: response.payload };
    }
    await sleep(2000);
  }
  if (sawSignIn) return { signedOut: true };
  return { missing: true };
}

async function downloadDvic(url) {
  const response = await fetch(url, { credentials: "include", redirect: "follow" });
  if (!response.ok) {
    throw new Error("Amazon did not hand over the inspection file.");
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error("Amazon opened a page instead of the inspection file.");
  }
  if (bytes.length > 8 * 1024 * 1024) {
    throw new Error("The inspection file is too large.");
  }
  return bytes;
}

async function publishPage(stored, id, label, payload, fingerprints) {
  const stamp = await fingerprint(payload.rawText || "");
  if (fingerprints[id] === stamp) return `${label}: unchanged.`;
  const summary = await postAmazonPage(stored, payload);
  fingerprints[id] = stamp;
  return `${label}: ${summary}`;
}

async function publishTarget(stored, target, result, fingerprints) {
  if (result.signedOut) {
    return "Amazon needs a sign-in. Open logistics.amazon.com and sign in, then Sync now.";
  }
  if (!result || result.missing) {
    return `${target.label}: the Amazon page did not finish loading.`;
  }

  if (target.dvic) {
    const links = Array.isArray(result.links) && result.links.length ? result.links : result.link ? [result.link] : [];
    if (links.length === 0) return `${target.label}: the Amazon page did not list a file.`;
    const lines = [];
    for (const link of links) {
      const bytes = await downloadDvic(link.url);
      const fileName = String(link.fileName || "dvic.xlsx").toLowerCase().endsWith(".xlsx")
        ? link.fileName
        : `${link.fileName || "dvic"}.xlsx`;
      const stampKey = `dvic:${fileName}`;
      const stamp = await fingerprint(`${fileName}:${bytes.length}:${bytes.slice(0, 64).join(",")}`);
      if (fingerprints[stampKey] === stamp) {
        lines.push(`${fileName}: unchanged.`);
        continue;
      }
      const summary = await postDvicFile(stored, fileName, bytes);
      fingerprints[stampKey] = stamp;
      lines.push(summary);
    }
    return `${target.label}: ${lines.join(" ")}`;
  }

  return publishPage(stored, target.id, target.label, result.payload, fingerprints);
}

async function publishDvicByVan(stored, state, fingerprints) {
  await navigate(state, "https://logistics.amazon.com/fleet-management/#vehicles");
  await chrome.scripting.executeScript({
    target: { tabId: state.tabId },
    files: ["fleet-hook.js"],
    world: "MAIN",
  }).catch(() => null);
  const listed = await messageTab(state.tabId, "OLOG_LIST_FLEET_VANS").catch(() => null);
  const vans = Array.isArray(listed?.vans) ? listed.vans.slice(0, 300) : [];
  if (vans.length === 0) return "DVIC by van: Amazon did not list the vans.";

  const items = [];
  for (let index = 0; index < vans.length; index += 1) {
    const van = vans[index];
    await writeStatus({
      running: true,
      lines: [`Reading DVIC ${index + 1}/${vans.length}…`],
    });
    const fetched = await messageTab(state.tabId, "OLOG_FETCH_VAN_DVIC", {
      vin: van.vin,
      fleetType: van.fleetType,
    }).catch(() => null);
    if (fetched?.signedOut) return "DVIC by van: Amazon needs a sign-in.";
    if (Array.isArray(fetched?.items)) items.push(...fetched.items);
    await sleep(400);
  }

  const kept = items.slice(0, 2000);
  if (kept.length === 0) return "DVIC by van: Amazon did not return inspection times.";
  const stamp = await fingerprint(JSON.stringify(kept.map((item) => [item.van, item.date, item.label, item.seconds])));
  if (fingerprints["dvic-vans"] === stamp) return "DVIC by van: unchanged.";
  const summary = await postDvicTimes(stored, kept);
  fingerprints["dvic-vans"] = stamp;
  return `DVIC by van: ${summary}`;
}

async function publishPerformanceFiles(stored, state, fingerprints) {
  const files = [
    {
      id: "driver-scorecard",
      label: "Driver scorecard",
      url: "https://logistics.amazon.com/performance?pageId=dsp_dashboard_overview&tabId=overview-dsp&timeFrame=Weekly",
      fileName: "DSP_Overview_Dashboard.csv",
    },
    {
      id: "weekly-feedback",
      label: "Customer feedback",
      url: "https://logistics.amazon.com/performance?pageId=dsp_customer_delivery_feedback_negative&tabId=customer-delivery-feedback-weekly-tab&timeFrame=Weekly",
      fileName: "DSP_Customer_Delivery_Feedback_negative.csv",
    },
    {
      id: "weekly-rts",
      label: "Weekly RTS",
      url: "https://logistics.amazon.com/performance?pageId=dsp_return_to_station&tabId=dsp-return-to-station-weekly-tab&timeFrame=Weekly",
      fileName: "Quality_RTS.csv",
    },
    {
      id: "weekly-concessions",
      label: "Concessions and DSB",
      url: "https://logistics.amazon.com/performance?pageId=dsp_delivery_concessions&tabId=delivery-concessions-weekly-tab&timeFrame=Weekly",
      fileName: "DSP_Delivery_Concessions.csv",
    },
    {
      id: "weekly-safety",
      label: "Netradyne safety",
      url: "https://logistics.amazon.com/performance?pageId=dsp_safety&tabId=safety-dsp-weekly-tab&timeFrame=Weekly",
      fileName: "Safety_Dashboard.csv",
    },
  ];
  const lines = [];
  let weekHint = null;
  for (const file of files) {
    await navigate(state, file.url);
    await chrome.scripting.executeScript({
      target: { tabId: state.tabId },
      files: ["fleet-hook.js"],
      world: "MAIN",
    }).catch(() => null);
    const captured = await messageTab(state.tabId, "OLOG_CAPTURE_PERFORMANCE_CSV").catch(() => null);
    if (!captured?.ok || !captured.bytes?.length) {
      lines.push(`${file.label}: Amazon did not hand over the weekly file.`);
      continue;
    }
    const fileName =
      captured.fileName &&
      captured.fileName !== "VehiclesData.csv" &&
      captured.fileName !== "performance.csv" &&
      captured.fileName !== "empty-performance.csv"
        ? captured.fileName
        : file.fileName;
    const stamp = await fingerprint(`${file.id}:${captured.bytes.length}`);
    if (fingerprints[file.id] === stamp) {
      lines.push(`${file.label}: unchanged.`);
      continue;
    }
    if (captured.week) weekHint = captured.week;
    const summary = await postPerformanceFile(
      stored,
      fileName,
      new Uint8Array(captured.bytes),
      captured.week || weekHint
    );
    fingerprints[file.id] = stamp;
    lines.push(`${file.label}: ${summary}`);
  }

  const weekNumber = weekHint && String(weekHint).match(/(\d{1,2})/);
  const reportUrl = weekNumber
    ? `${REPORT_LIST_URL}&timeFrame=Weekly&to=${new Date().getFullYear()}-W${Number(weekNumber[1])}`
    : REPORT_LIST_URL;
  await navigate(state, reportUrl);
  const pod = await waitForPodFile(state.tabId);
  if (!pod) {
    lines.push("POD details: Amazon did not list the weekly POD file.");
    return lines;
  }
  const downloaded = await messageTab(state.tabId, "OLOG_DOWNLOAD_REPORT_FILE", pod).catch(() => null);
  if (!downloaded?.ok || !downloaded.bytes) {
    lines.push("POD details: Amazon did not hand over the weekly file.");
    return lines;
  }
  const stamp = await fingerprint(`weekly-pod:${downloaded.bytes.length}`);
  if (fingerprints["weekly-pod"] === stamp) {
    lines.push("POD details: unchanged.");
    return lines;
  }
  const summary = await postPerformanceFile(
    stored,
    pod.fileName || "POD-Details.pdf",
    new Uint8Array(downloaded.bytes),
    weekHint
  );
  fingerprints["weekly-pod"] = stamp;
  lines.push(`POD details: ${summary}`);
  return lines;
}

async function publishTodayRoutes(stored, state, fingerprints) {
  const day = stationDay();
  const serviceAreaId = await resolveServiceAreaId(state);
  await navigate(state, routesPageUrl(day, null, serviceAreaId));
  await chrome.scripting.executeScript({
    target: { tabId: state.tabId },
    files: ["fleet-hook.js"],
    world: "MAIN",
  }).catch(() => null);
  const page = await messageTab(state.tabId, "OLOG_COLLECT_AMAZON_PAGE").catch(() => null);
  const text = page?.payload?.rawText || "";
  if (page?.ok && looksSignedOut(text, page.payload?.sourceUrl || "")) {
    return "Amazon needs a sign-in. Open logistics.amazon.com and sign in, then Sync now.";
  }
  const captured = await messageTab(state.tabId, "OLOG_CAPTURE_TODAY_ROUTES").catch(() => null);
  if (!captured?.ok || !captured.bytes?.length) {
    return "Today routes: Amazon did not hand over the routes file.";
  }
  const fileName = captured.fileName || "Routes_export.xlsx";
  const stamp = await fingerprint(`today-routes:${fileName}:${captured.bytes.length}`);
  if (fingerprints["today-routes"] === stamp) {
    return "Today routes: unchanged.";
  }
  const summary = await postRoutesFile(stored, fileName, new Uint8Array(captured.bytes));
  fingerprints["today-routes"] = stamp;
  return `Today routes: ${summary}`;
}

async function publishTodayItineraries(stored, state, fingerprints) {
  const day = stationDay();
  const serviceAreaId = await resolveServiceAreaId(state);
  await navigate(state, itinerariesPageUrl(day, serviceAreaId));
  await chrome.scripting.executeScript({
    target: { tabId: state.tabId },
    files: ["fleet-hook.js"],
    world: "MAIN",
  }).catch(() => null);
  const page = await messageTab(state.tabId, "OLOG_COLLECT_AMAZON_PAGE").catch(() => null);
  const text = page?.payload?.rawText || "";
  if (page?.ok && looksSignedOut(text, page.payload?.sourceUrl || "")) {
    return "Amazon needs a sign-in. Open logistics.amazon.com and sign in, then Sync now.";
  }
  const captured = await messageTab(state.tabId, "OLOG_CAPTURE_TODAY_ITINERARIES").catch(() => null);
  if (!captured?.ok || !captured.bytes?.length) {
    return "Today itineraries: Amazon did not hand over the itineraries file.";
  }
  const fileName = captured.fileName || "Itineraries_export.xlsx";
  const stamp = await fingerprint(`today-itineraries:${fileName}:${captured.bytes.length}`);
  if (fingerprints["today-itineraries"] === stamp) {
    return "Today itineraries: unchanged.";
  }
  const summary = await postItinerariesFile(stored, fileName, new Uint8Array(captured.bytes));
  fingerprints["today-itineraries"] = stamp;
  return `Today itineraries: ${summary}`;
}

async function readFleetRoster(state) {
  await navigate(state, "https://logistics.amazon.com/fleet-management/#vehicles");
  await chrome.scripting.executeScript({
    target: { tabId: state.tabId },
    files: ["fleet-hook.js"],
    world: "MAIN",
  }).catch(() => null);
  const captured = await messageTab(state.tabId, "OLOG_CAPTURE_FLEET").catch(() => null);
  if (captured?.ok && captured.bytes?.length) return captured;
  return null;
}

async function readFleetList(state) {
  await navigate(state, "https://logistics.amazon.com/fleet-management#vehicles");
  await messageTab(state.tabId, "OLOG_OPEN_VEHICLE_LIST").catch(() => null);
  const started = Date.now();
  let signedOut = false;
  while (Date.now() - started < PAGE_WAIT_MS) {
    const page = await messageTab(state.tabId, "OLOG_COLLECT_AMAZON_PAGE").catch(() => null);
    const text = page?.payload?.rawText || "";
    if (page?.ok && looksSignedOut(text, page.payload?.sourceUrl || "")) {
      signedOut = true;
      break;
    }
    if (page?.ok && /\b[A-HJ-NPR-Z0-9]{17}\b/i.test(text)) break;
    await messageTab(state.tabId, "OLOG_OPEN_VEHICLE_LIST").catch(() => null);
    await sleep(2000);
  }
  if (signedOut) return { signedOut: true };
  const response = await messageTab(state.tabId, "OLOG_COLLECT_FLEET_PAGES").catch(() => null);
  if (response?.ok && /\b[A-HJ-NPR-Z0-9]{17}\b/i.test(response.payload?.rawText || "")) {
    return response.payload;
  }
  return { missing: true };
}

async function collectFrameList(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () => ({
      href: location.href,
      text: (document.body?.innerText || "").replace(/\u00a0/g, " ").slice(0, 30000),
    }),
  });
  return (results || []).map((row) => row.result).filter(Boolean);
}

async function collectFrames(tabId) {
  const parts = await collectFrameList(tabId);
  return {
    href: parts[0]?.href || "",
    text: parts.map((part) => part.text).filter(Boolean).join("\n").slice(0, 80000),
  };
}

function openedReportText(frames) {
  const usable = frames
    .filter((frame) => frame.text && !isReportList(frame.text) && reportReady(frame.text))
    .sort((a, b) => b.text.length - a.text.length);
  return usable[0]?.text || "";
}

const SUPPLEMENTARY_REPORT_IDS = new Set([
  "fleet-execution",
  "fleet-condition",
  "controllable-vans",
  "engine-off",
]);

function normalizeReportName(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function knownSupplementaryReport(name) {
  const wanted = normalizeReportName(name);
  return KNOWN_REPORTS.find(
    (item) =>
      SUPPLEMENTARY_REPORT_IDS.has(item.id) &&
      (normalizeReportName(item.label) === wanted ||
        wanted.includes(normalizeReportName(item.label)) ||
        normalizeReportName(item.label).includes(wanted))
  );
}

async function readReportPageText(tabId) {
  const page = await messageTab(tabId, "OLOG_COLLECT_AMAZON_PAGE").catch(() => null);
  const parts = await collectFrameList(tabId).catch(() => []);
  const texts = [page?.payload?.rawText, ...parts.map((part) => part.text)].filter(Boolean);
  return openedReportText(texts.map((text) => ({ text })));
}

const REPORT_LIST_URL =
  "https://logistics.amazon.com/performance?navMenuVariant=external&pageId=dsp_supp_reports";

async function waitForReportList(tabId) {
  const started = Date.now();
  while (Date.now() - started < PAGE_WAIT_MS) {
    const listed = await messageTab(tabId, "OLOG_LIST_REPORTS").catch(() => null);
    if (listed?.reports?.length) return listed;
    await sleep(2000);
  }
  return { reports: [], files: [] };
}

async function waitForPodFile(tabId) {
  const started = Date.now();
  while (Date.now() - started < PAGE_WAIT_MS) {
    const listed = await messageTab(tabId, "OLOG_LIST_REPORTS").catch(() => null);
    const pod = (listed?.files ?? []).find((file) => /pod-?details\.pdf/i.test(file.fileName || ""));
    if (pod) return pod;
    await sleep(2000);
  }
  return null;
}

async function waitForOpenedReport(tabId) {
  const started = Date.now();
  while (Date.now() - started < REPORT_WAIT_MS) {
    const text = await readReportPageText(tabId);
    if (text) return text;
    await sleep(2000);
  }
  return "";
}

async function publishReports(stored, state, fingerprints) {
  const lines = [];
  for (const report of KNOWN_REPORTS.filter((item) => item.id === "safety" || item.id === "quality")) {
    await navigate(state, report.url);
    const text = await waitForOpenedReport(state.tabId);
    if (!text) {
      lines.push(`${report.label}: the report body did not finish loading.`);
      continue;
    }
    lines.push(
      await publishPage(
        stored,
        `report:${report.id}`,
        report.label,
        {
          sourceUrl: report.url,
          pageTitle: report.label,
          rawText: reportBody(text).slice(0, 80000),
        },
        fingerprints
      )
    );
  }

  await navigate(state, REPORT_LIST_URL);
  await waitForReportList(state.tabId);
  const linked = await messageTab(state.tabId, "OLOG_FIND_REPORT_LINKS").catch(() => null);
  for (const entry of linked?.links ?? []) {
    if (!/netradyne|lap\s*belt/i.test(`${entry.label || ""} ${entry.url || ""}`)) continue;
    const pageTitle = entry.label || entry.id || "Report";
    await navigate(state, entry.url);
    await sleep(2500);
    const text = await waitForOpenedReport(state.tabId);
    if (!text || isReportList(text) || (text.length < 250 && /site terms|privacy notice/i.test(text))) {
      lines.push(`${pageTitle}: the report body did not finish loading.`);
      continue;
    }
    lines.push(
      await publishPage(
        stored,
        `report:${entry.id || pageTitle}`,
        pageTitle,
        {
          sourceUrl: entry.url || REPORT_LIST_URL,
          pageTitle,
          rawText: reportBody(text).slice(0, 80000),
        },
        fingerprints
      )
    );
  }

  const publishedSupplementary = new Set();
  for (const report of KNOWN_REPORTS.filter((item) => SUPPLEMENTARY_REPORT_IDS.has(item.id))) {
    await navigate(state, report.url);
    await sleep(3000);
    const text = await waitForOpenedReport(state.tabId);
    if (!text || isReportList(text)) {
      lines.push(`${report.label}: the report body did not finish loading.`);
      continue;
    }
    publishedSupplementary.add(normalizeReportName(report.label));
    lines.push(
      await publishPage(
        stored,
        `report:${report.id}`,
        report.label,
        {
          sourceUrl: report.url,
          pageTitle: report.label,
          rawText: reportBody(text).slice(0, 80000),
        },
        fingerprints
      )
    );
  }

  await navigate(state, REPORT_LIST_URL);
  const listed = await waitForReportList(state.tabId);
  if (!listed.reports?.length) {
    if (publishedSupplementary.size === 0) {
      lines.push("Supplementary reports: Amazon did not list the reports.");
    }
    return { lines };
  }

  for (const name of listed.reports) {
    if (publishedSupplementary.has(normalizeReportName(name))) {
      continue;
    }
    const direct = knownSupplementaryReport(name);
    const before = new Set((await chrome.tabs.query({})).map((tab) => tab.id));
    if (direct) {
      await navigate(state, direct.url);
    } else {
      await navigate(state, REPORT_LIST_URL);
      await waitForReportList(state.tabId);
      const opened = await messageTab(state.tabId, "OLOG_OPEN_REPORT", { name }).catch(() => null);
      if (!opened?.ok) {
        lines.push(`${name}: the report did not open.`);
        continue;
      }
      await sleep(1500);
    }
    const amazonTabs = await chrome.tabs.query({ url: "https://logistics.amazon.com/*" });
    const extra = amazonTabs.find((tab) => tab.id && !before.has(tab.id));
    const readTab = extra?.id || state.tabId;
    const text = await waitForOpenedReport(readTab);
    if (extra?.id) await chrome.tabs.remove(extra.id).catch(() => null);
    if (!text || isReportList(text)) {
      lines.push(`${name}: the report body did not finish loading.`);
      continue;
    }
    lines.push(
      await publishPage(
        stored,
        `report:${name}`,
        name,
        {
          sourceUrl: direct?.url || REPORT_LIST_URL,
          pageTitle: name,
          rawText: reportBody(text).slice(0, 80000),
        },
        fingerprints
      )
    );
  }

  await navigate(state, REPORT_LIST_URL);
  const files = (await waitForReportList(state.tabId)).files ?? [];
  for (const file of files) {
    const downloaded = await messageTab(state.tabId, "OLOG_DOWNLOAD_REPORT_FILE", file).catch(() => null);
    if (!downloaded?.ok || !downloaded.bytes) {
      lines.push(`${file.fileName}: Amazon did not hand over the file.`);
      continue;
    }
    const stamp = await fingerprint(`${file.fileName}:${downloaded.bytes.length}`);
    const stampKey = `report-file:${file.fileName}`;
    if (fingerprints[stampKey] === stamp) {
      lines.push(`${file.fileName}: unchanged.`);
      continue;
    }
    const summary = await postReportFile(stored, file.fileName, new Uint8Array(downloaded.bytes));
    fingerprints[stampKey] = stamp;
    lines.push(`${file.fileName}: ${summary}`);
  }

  return { lines };
}

function breaksSummary(text) {
  const cut = text.search(/DA Breaks|Find a driver/i);
  return (cut > 0 ? text.slice(0, cut) : text).slice(0, 8000);
}

async function publishMeals(stored, state, fingerprints) {
  await navigate(state, "https://logistics.amazon.com/compliance-dashboard");
  const breaksStarted = Date.now();
  while (Date.now() - breaksStarted < PAGE_WAIT_MS) {
    await messageTab(state.tabId, "OLOG_OPEN_BREAKS").catch(() => null);
    const page = await messageTab(state.tabId, "OLOG_COLLECT_AMAZON_PAGE").catch(() => null);
    const text = page?.payload?.rawText || "";
    const url = page?.payload?.sourceUrl || "";
    if (page?.ok && looksSignedOut(text, url)) return "Meal breaks: Amazon needs a sign-in.";
    if (/missing breaks|meal waiver|first break|shorter break/i.test(text)) {
      const breaksLine = await publishPage(stored, "meal", "Meal breaks", {
        sourceUrl: url.startsWith("https://logistics.amazon.com/")
          ? url
          : "https://logistics.amazon.com/compliance-dashboard",
        pageTitle: "Meal breaks",
        rawText: breaksSummary(text),
      }, fingerprints);
      const scanLine = await publishScanGaps(stored, state, fingerprints);
      return `${breaksLine} ${scanLine}`;
    }
    await sleep(2000);
  }

  return publishScanGaps(stored, state, fingerprints);
}

function stationDay() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

const FALLBACK_SERVICE_AREA_ID = "f179c46f-89ce-4e5e-946c-450eca850919";

async function resolveServiceAreaId(state) {
  const response = await messageTab(state.tabId, "OLOG_RESOLVE_SERVICE_AREA").catch(() => null);
  if (response?.ok && response.serviceAreaId) return String(response.serviceAreaId);
  return FALLBACK_SERVICE_AREA_ID;
}

function itinerariesPageUrl(day, serviceAreaId) {
  return `https://logistics.amazon.com/operations/execution/itineraries?navMenuVariant=external&provider=ALL_DRIVERS&selectedDay=${day}&serviceAreaId=${encodeURIComponent(serviceAreaId)}`;
}

function routesPageUrl(day, routeId, serviceAreaId) {
  const path = routeId
    ? `https://logistics.amazon.com/operations/execution/dv/routes/${encodeURIComponent(routeId)}`
    : "https://logistics.amazon.com/operations/execution/dv/routes";
  return `${path}?navMenuVariant=external&provider=ALL_DRIVERS&selectedDay=${day}&serviceAreaId=${encodeURIComponent(serviceAreaId)}`;
}

async function publishScanGaps(stored, state, fingerprints) {
  const day = stationDay();
  const serviceAreaId = await resolveServiceAreaId(state);
  await navigate(state, routesPageUrl(day, null, serviceAreaId));
  await chrome.scripting.executeScript({
    target: { tabId: state.tabId },
    files: ["fleet-hook.js"],
    world: "MAIN",
  }).catch(() => null);
  const listed = await messageTab(state.tabId, "OLOG_WAIT_ROUTE_SUMMARIES").catch(() => null);
  let routes = Array.isArray(listed?.routes) ? listed.routes.slice(0, 200) : [];
  if (routes.length === 0) return "Scan gaps: Amazon did not list today's routes.";
  const todayCodes = new Set((await fetchTodayRouteCodes(stored)).map((code) => code.toUpperCase()));
  if (todayCodes.size > 0) {
    const matched = routes.filter((route) => todayCodes.has(String(route.routeCode || "").trim().toUpperCase()));
    if (matched.length > 0) routes = matched;
  }

  const lines = ["Scan gaps", `Showing data for ${day}`];
  for (let index = 0; index < routes.length; index += 1) {
    const route = routes[index];
    await writeStatus({
      running: true,
      lines: [`Reading package scans ${index + 1}/${routes.length}…`],
    });
    await navigate(state, routesPageUrl(day, route.routeId, serviceAreaId));
    await chrome.scripting.executeScript({
      target: { tabId: state.tabId },
      files: ["fleet-hook.js"],
      world: "MAIN",
    }).catch(() => null);
    const gap = await messageTab(state.tabId, "OLOG_WAIT_ROUTE_GAP", { routeId: route.routeId }).catch(() => null);
    const code = (route.routeCode || `Route ${index + 1}`).trim().replace(/\s+/g, " ").toUpperCase();
    const gapText = gap?.mealGapMinutes != null ? `longest gap ${gap.mealGapMinutes} min` : "longest gap not readable";
    const amazonText =
      route.amazonMealMinutes != null ? ` Amazon meal break ${route.amazonMealMinutes} min` : "";
    lines.push(`${code} ${gapText}${amazonText}`);
    await sleep(400);
  }

  return publishPage(stored, "scan-gaps", "Scan gaps", {
    sourceUrl: routesPageUrl(day, null, serviceAreaId),
    pageTitle: "Scan gaps",
    rawText: lines.join("\n").slice(0, 80000),
  }, fingerprints);
}

async function publishDvicInsights(stored, state, fingerprints) {
  await navigate(state, "https://logistics.amazon.com/fleet-management");
  const started = Date.now();
  while (Date.now() - started < PAGE_WAIT_MS) {
    const opened = await messageTab(state.tabId, "OLOG_OPEN_REPORT", { name: "DVIC Insights" }).catch(() => null);
    if (opened?.ok) break;
    const loose = await messageTab(state.tabId, "OLOG_OPEN_REPORT", { name: "DVIC Insights (7 days)" }).catch(() => null);
    if (loose?.ok) break;
    await sleep(2000);
  }
  const insightStarted = Date.now();
  let body = "";
  let sourceUrl = "https://logistics.amazon.com/fleet-management";
  while (Date.now() - insightStarted < PAGE_WAIT_MS) {
    const page = await messageTab(state.tabId, "OLOG_COLLECT_AMAZON_PAGE").catch(() => null);
    const text = page?.payload?.rawText || "";
    sourceUrl = page?.payload?.sourceUrl || sourceUrl;
    if (/dvic insights/i.test(text) && /pre-trip|post-trip|inspection/i.test(text) && text.length > 200) {
      body = text;
      break;
    }
    await sleep(2000);
  }
  if (!body) {
    return "DVIC Insights: the inspection page did not open.";
  }
  return publishPage(
    stored,
    "report:dvic-insights",
    "DVIC Insights",
    {
      sourceUrl,
      pageTitle: "DVIC Insights",
      rawText: reportBody(body).slice(0, 80000),
    },
    fingerprints
  );
}

async function closeOwnedTab(state) {
  if (!state.tabId) return;
  await chrome.tabs.remove(state.tabId).catch(() => {});
  state.tabId = null;
  await chrome.storage.local.remove("syncTabId");
}

const LOAD_OUT_JOB_IDS = new Set(["routes", "dvic", "endOfDay", "mealBreaks"]);

const OLOG_DASHBOARD_URLS = [
  "http://localhost:3000/*",
  "http://127.0.0.1:3000/*",
  "https://olog-logistics.netlify.app/*",
];

async function notifyOlogDashboard(payload) {
  const tabs = await chrome.tabs.query({ url: OLOG_DASHBOARD_URLS });
  for (const tab of tabs) {
    if (!tab.id) continue;
    chrome.tabs.sendMessage(tab.id, { type: "OLOG_SYNC_LOAD_OUT_DONE", ...payload }).catch(() => {});
  }
}

async function runLoadOutJob(jobId) {
  if (!LOAD_OUT_JOB_IDS.has(jobId)) {
    return { ok: false, error: "Unknown sync job." };
  }
  if (running) {
    return { ok: false, error: "Another Amazon sync is already running." };
  }

  running = true;
  const state = { tabId: null };
  let line = "";
  try {
    const leftover = await chrome.storage.local.get("syncTabId");
    if (leftover.syncTabId) {
      await chrome.tabs.remove(leftover.syncTabId).catch(() => {});
      await chrome.storage.local.remove("syncTabId");
    }

    const stored = await chrome.storage.local.get(["apiUrl", "token", "tenantId", "syncFingerprints"]);
    if (!stored.apiUrl || !stored.token || !stored.tenantId) {
      return { ok: false, error: "Sign in to OLOG in the Amazon plugin first." };
    }

    const fingerprints = { ...(stored.syncFingerprints || {}) };
    await writeStatus({ running: true, startedAt: new Date().toISOString(), lines: [`Syncing ${jobId}…`] });

    if (jobId === "routes") {
      line = await publishTodayRoutes(stored, state, fingerprints);
    } else if (jobId === "dvic") {
      line = await publishDvicByVan(stored, state, fingerprints);
    } else if (jobId === "endOfDay") {
      line = await publishTodayItineraries(stored, state, fingerprints);
    } else if (jobId === "mealBreaks") {
      line = await publishMeals(stored, state, fingerprints);
    }

    await chrome.storage.local.set({ syncFingerprints: fingerprints });
    await writeStatus({ running: false, finishedAt: new Date().toISOString(), lines: [line] });

    const ok = Boolean(line) && !/needs a sign-in/i.test(line);
    const payload = { job: jobId, ok, line, error: ok ? undefined : line || "Amazon sync failed." };
    await notifyOlogDashboard(payload);
    return payload;
  } catch (error) {
    if (error instanceof ExpiredSignInError) {
      await chrome.storage.local.remove(["token", "tenantId"]);
      line = "The plugin sign-in expired. Sign in again.";
    } else {
      line = error instanceof Error ? error.message : "Sync failed.";
    }
    const payload = { job: jobId, ok: false, line, error: line };
    await notifyOlogDashboard(payload);
    return payload;
  } finally {
    await closeOwnedTab(state);
    running = false;
  }
}

export async function runSync() {
  if (running) return;
  running = true;
  const lines = [];
  const state = { tabId: null };
  try {
    const leftover = await chrome.storage.local.get("syncTabId");
    if (leftover.syncTabId) {
      await chrome.tabs.remove(leftover.syncTabId).catch(() => {});
      await chrome.storage.local.remove("syncTabId");
    }

    const stored = await chrome.storage.local.get(["apiUrl", "token", "tenantId", "syncFingerprints"]);
    if (!stored.apiUrl || !stored.token || !stored.tenantId) {
      await writeStatus({
        running: false,
        finishedAt: new Date().toISOString(),
        lines: ["Sign in to OLOG in the plugin first."],
      });
      return;
    }

    await writeStatus({ running: true, startedAt: new Date().toISOString(), lines: ["Syncing with Amazon…"] });
    const fingerprints = { ...(stored.syncFingerprints || {}) };

    for (const target of TARGETS) {
      let result = null;
      if (target.todayRoutes) {
        lines.push(await publishTodayRoutes(stored, state, fingerprints));
        await writeStatus({ running: true, lines: [...lines] });
        continue;
      }

      if (target.todayItineraries) {
        lines.push(await publishTodayItineraries(stored, state, fingerprints));
        await writeStatus({ running: true, lines: [...lines] });
        continue;
      }

      if (target.demand) {
        await navigate(state, "https://logistics.amazon.com/scheduling/planning");
        const demand = await messageTab(state.tabId, "OLOG_CAPTURE_DEMAND").catch(() => null);
        if (demand?.signedOut) {
          lines.push("Amazon needs a sign-in. Open logistics.amazon.com and sign in, then Sync now.");
          break;
        }
        if (demand?.ok && demand.payload?.rawText) {
          lines.push(await publishPage(stored, target.id, target.label, demand.payload, fingerprints));
        } else {
          lines.push("Route targets: Amazon did not return the daily targets.");
        }
        await writeStatus({ running: true, lines: [...lines] });
        continue;
      }

      if (target.dailyApi) {
        await navigate(state, "https://logistics.amazon.com/performance");
        const daily = await messageTab(state.tabId, "OLOG_CAPTURE_DAILY").catch(() => null);
        if (daily?.signedOut) {
          lines.push("Amazon needs a sign-in. Open logistics.amazon.com and sign in, then Sync now.");
          break;
        }
        if (daily?.ok && daily.payload?.rawText) {
          lines.push(await publishPage(stored, target.id, target.label, daily.payload, fingerprints));
          await writeStatus({ running: true, lines: [...lines] });
          continue;
        }
      }

      if (target.dvicVans) {
        lines.push(await publishDvicByVan(stored, state, fingerprints));
        await writeStatus({ running: true, lines: [...lines] });
        continue;
      }

      if (target.fleetList) {
        const roster = await readFleetRoster(state);
        if (roster?.bytes?.length) {
          const fileName = roster.fileName || "VehiclesData.xlsx";
          const stamp = await fingerprint(`${fileName}:${roster.bytes.length}`);
          if (fingerprints["van-roster"] === stamp) {
            lines.push("Van roster: unchanged.");
          } else {
            const summary = await postFleetFile(stored, fileName, new Uint8Array(roster.bytes));
            fingerprints["van-roster"] = stamp;
            lines.push(`Van roster: ${summary}`);
          }
          const efr = await messageTab(state.tabId, "OLOG_CAPTURE_FLEET_EFR").catch(() => null);
          if (efr?.ok && efr.week) {
            const efrStamp = await fingerprint(JSON.stringify(efr.week));
            if (fingerprints["van-efr"] === efrStamp) {
              lines.push("Weekly EFR: unchanged.");
            } else {
              const summary = await postFleetEfr(stored, efr.week);
              fingerprints["van-efr"] = efrStamp;
              lines.push(`Weekly EFR: ${summary}`);
            }
          } else {
            lines.push("Weekly EFR: Amazon did not return the fleet payment numbers.");
          }
          await writeStatus({ running: true, lines: [...lines] });
          continue;
        }
        result = await readFleetList(state);
        if (result?.signedOut) {
          lines.push("Amazon needs a sign-in. Open logistics.amazon.com and sign in, then Sync now.");
          break;
        }
        if (result?.rawText) {
          lines.push(await publishPage(stored, target.id, target.label, result, fingerprints));
        } else {
          lines.push(`${target.label}: the Amazon page did not finish loading.`);
        }
        await writeStatus({ running: true, lines: [...lines] });
        continue;
      }

      result = await readOpenPage(target, state.tabId);
      if (!result) {
        for (const url of target.urls) {
          await navigate(state, url);
          result = await readOwnedPage(state.tabId, target);
          if (result.signedOut || !result.missing) break;
        }
      }
      const line = await publishTarget(stored, target, result, fingerprints);
      lines.push(line);
      if (target.id === "performance" && !result?.signedOut) {
        lines.push(...(await publishPerformanceFiles(stored, state, fingerprints)));
      }
      await writeStatus({ running: true, lines: [...lines] });
      if (result?.signedOut) break;
    }

    if (!lines.some((line) => /needs a sign-in/i.test(line))) {
      lines.push(await publishMeals(stored, state, fingerprints));
      await writeStatus({ running: true, lines: [...lines] });
      const reports = await publishReports(stored, state, fingerprints);
      lines.push(...(reports.lines ?? []));
      lines.push(await publishDvicInsights(stored, state, fingerprints));
      if (reports.signedOut) {
        lines.push("Amazon needs a sign-in. Open logistics.amazon.com and sign in, then Sync now.");
      }
      await writeStatus({ running: true, lines: [...lines] });
    }

    await chrome.storage.local.set({ syncFingerprints: fingerprints });
    await writeStatus({
      running: false,
      finishedAt: new Date().toISOString(),
      lines,
    });
    const ok = lines.length > 0 && !lines.some((line) => /needs a sign-in/i.test(line));
    await notifyOlogDashboard({ type: "OLOG_SYNC_FULL_DONE", job: "full", ok, lines });
  } catch (error) {
    if (error instanceof ExpiredSignInError) {
      await chrome.storage.local.remove(["token", "tenantId"]);
      lines.push("The plugin sign-in expired. Sign in again.");
    } else {
      lines.push(error instanceof Error ? error.message : "Sync failed.");
    }
    await writeStatus({
      running: false,
      finishedAt: new Date().toISOString(),
      lines,
    });
    await notifyOlogDashboard({
      type: "OLOG_SYNC_FULL_DONE",
      job: "full",
      ok: false,
      lines,
      error: lines[lines.length - 1] || "Sync failed.",
    });
  } finally {
    await closeOwnedTab(state);
    running = false;
  }
}

function schedule() {
  chrome.alarms.create(PERIOD_ALARM, { periodInMinutes: 15 });
}

chrome.runtime.onInstalled.addListener(() => {
  schedule();
  chrome.alarms.create(SOON_ALARM, { delayInMinutes: 1 });
});

chrome.runtime.onStartup.addListener(() => {
  schedule();
  chrome.alarms.create(SOON_ALARM, { delayInMinutes: 1 });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === PERIOD_ALARM || alarm.name === SOON_ALARM) {
    void runSync();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "OLOG_PING") {
    sendResponse({ ok: true });
    return;
  }
  if (message?.type === "OLOG_SYNC_NOW") {
    void runSync();
    sendResponse({ ok: true });
    return;
  }
  if (message?.type === "OLOG_SYNC_LOAD_OUT") {
    void runLoadOutJob(message.job).then(sendResponse);
    return true;
  }
});
