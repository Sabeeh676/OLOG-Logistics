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
  return found.slice(0, 6);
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
  if (type === "OLOG_FIND_DVIC_LINK" || type === "OLOG_FIND_DVIC_LINKS") {
    const links = findDvicWorkbookLinks();
    sendResponse(links.length ? { found: true, links, url: links[0].url, fileName: links[0].fileName } : { found: false, links: [] });
    return true;
  }

  if (type === "OLOG_FIND_REPORT_LINKS") {
    sendResponse({ links: findReportLinks() });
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
