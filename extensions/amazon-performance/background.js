import { ExpiredSignInError, fingerprint, postAmazonPage, postDvicFile } from "./sync.js";

const PERIOD_ALARM = "olog-amazon-sync";
const SOON_ALARM = "olog-amazon-sync-soon";
const PAGE_WAIT_MS = 25000;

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
    urls: ["https://logistics.amazon.com/dspconsolelev2"],
    urlIncludes: /dspconsole/i,
    ready: (text) => /itineraries|on-road safety|route target|work summary|delivery completion rate/i.test(text),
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

function reportReady(text) {
  const body = reportBody(text);
  if (/no data/i.test(body) && body.length > 30) return true;
  return /\d/.test(body) && /week|van|trip|compliance|belt|camera|execution|condition|engine|defect|score|rate|driver/i.test(body);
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

async function messageTab(tabId, type) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type });
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"],
    });
    return chrome.tabs.sendMessage(tabId, { type });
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
  while (Date.now() - started < PAGE_WAIT_MS) {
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

async function collectFrames(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () => ({
      href: location.href,
      text: (document.body?.innerText || "").replace(/\u00a0/g, " ").slice(0, 30000),
    }),
  });
  const parts = (results || []).map((row) => row.result).filter(Boolean);
  return {
    href: parts[0]?.href || "",
    text: parts.map((part) => part.text).filter(Boolean).join("\n").slice(0, 80000),
  };
}

async function publishReports(stored, state, fingerprints) {
  await navigate(state, "https://logistics.amazon.com/performance?navMenuVariant=external&pageId=dsp_supp_reports");
  await sleep(2000);
  const discovered = await messageTab(state.tabId, "OLOG_FIND_REPORT_LINKS").catch(() => null);
  const reports = [...KNOWN_REPORTS];
  for (const link of discovered?.links ?? []) {
    if (!reports.some((report) => report.id === link.id)) {
      reports.push({ id: link.id, label: link.label || link.id, url: link.url });
    }
  }

  const lines = [];
  for (const report of reports) {
    await navigate(state, report.url);
    const started = Date.now();
    let payload = null;
    let signedOut = false;
    while (Date.now() - started < PAGE_WAIT_MS) {
      const frames = await collectFrames(state.tabId).catch(() => null);
      const text = frames?.text || "";
      if (looksSignedOut(text, frames?.href || "")) {
        signedOut = true;
        break;
      }
      if (reportReady(text)) {
        payload = {
          sourceUrl: report.url,
          pageTitle: report.label,
          rawText: reportBody(text).slice(0, 80000),
        };
        break;
      }
      await sleep(2000);
    }
    if (signedOut) return { signedOut: true, lines };
    if (!payload) {
      lines.push(`${report.label}: the report body did not finish loading.`);
      continue;
    }
    lines.push(await publishPage(stored, `report:${report.id}`, report.label, payload, fingerprints));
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
      return publishPage(stored, "meal", "Meal breaks", {
        sourceUrl: url.startsWith("https://logistics.amazon.com/")
          ? url
          : "https://logistics.amazon.com/compliance-dashboard",
        pageTitle: "Meal breaks",
        rawText: breaksSummary(text),
      }, fingerprints);
    }
    await sleep(2000);
  }

  await navigate(state, "https://logistics.amazon.com/dspconsolelev2");
  const started = Date.now();
  let link = null;
  while (Date.now() - started < PAGE_WAIT_MS) {
    const page = await messageTab(state.tabId, "OLOG_COLLECT_AMAZON_PAGE").catch(() => null);
    const text = page?.payload?.rawText || "";
    const url = page?.payload?.sourceUrl || "";
    if (page?.ok && looksSignedOut(text, url)) return "Meal breaks: Amazon needs a sign-in.";
    const found = await messageTab(state.tabId, "OLOG_FIND_ITINERARY_LINK").catch(() => null);
    if (found?.found && found.url) {
      link = found.url;
      break;
    }
    await sleep(2000);
  }
  if (!link) return "Meal breaks: Amazon did not list an itinerary page.";

  await navigate(state, link);
  const result = await readOwnedPage(state.tabId, {
    ready: (text) => /meal break|lunch break|rest break|clock in|clock out/i.test(text),
  });
  if (result?.signedOut) return "Meal breaks: Amazon needs a sign-in.";
  if (!result?.payload) return "Meal breaks: the itinerary page did not list break times.";
  return publishPage(stored, "meal", "Meal breaks", result.payload, fingerprints);
}

async function closeOwnedTab(state) {
  if (!state.tabId) return;
  await chrome.tabs.remove(state.tabId).catch(() => {});
  state.tabId = null;
  await chrome.storage.local.remove("syncTabId");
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
      if (target.fleetList) {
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
      await writeStatus({ running: true, lines: [...lines] });
      if (result?.signedOut) break;
    }

    if (!lines.some((line) => /needs a sign-in/i.test(line))) {
      lines.push(await publishMeals(stored, state, fingerprints));
      await writeStatus({ running: true, lines: [...lines] });
      const reports = await publishReports(stored, state, fingerprints);
      lines.push(...(reports.lines ?? []));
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
  if (message?.type !== "OLOG_SYNC_NOW") return;
  void runSync();
  sendResponse({ ok: true });
});
