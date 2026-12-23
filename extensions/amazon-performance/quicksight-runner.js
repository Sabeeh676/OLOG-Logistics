import {
  dashboardIdFromUrl,
  sanitizeDashboard,
  MAX_ROWS_EXPORT as MAX_ROWS,
  MAX_COLUMNS_EXPORT as MAX_COLUMNS,
} from "./quicksight-sanitize.js";

const QS_HOST_RE = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.quicksight\.aws\.amazon\.com\//i;

let pending = null;
let runSeq = 0;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function urlKey(url) {
  try {
    const u = new URL(url);
    return `${u.pathname}|${String(u.searchParams.get("dashboardId") || "").toLowerCase()}`;
  } catch {
    return "";
  }
}

async function waitAt(tabId, url, timeoutMs = 60000) {
  const want = urlKey(url);
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (tab?.status === "complete" && urlKey(tab.url) === want) return tab;
    if (Date.now() > deadline) throw new Error("Amazon's dashboard page did not finish loading.");
    await sleep(300);
  }
}

async function messageAllFrames(tabId, message) {
  const replies = [];
  const frames = await chrome.webNavigation.getAllFrames({ tabId }).catch(() => []);
  for (const frame of frames || []) {
    if (frame.frameId == null) continue;
    try {
      const ack = await chrome.tabs.sendMessage(tabId, message, { frameId: frame.frameId });
      replies.push(ack);
    } catch {
      /* frame has no listener */
    }
  }
  if (message.type === "QS_COLLECT") {
    const hit = replies.find((r) => r?.ok === true);
    return hit || { ok: false, reason: "no_report_frame" };
  }
  return replies;
}

function waitResult(runId, tabId, endAt) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (pending?.runId === runId) pending = null;
      resolve(null);
    }, Math.max(0, endAt - Date.now()));
    pending = { runId, tabId, resolve, cancel: () => clearTimeout(timer) };
  });
}

export function initQuickSightCollector() {
  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "QS_COLLECT_RESULT") {
      const p = pending;
      if (!p || msg.runId !== p.runId) return;
      if (!sender?.tab || sender.tab.id !== p.tabId || !QS_HOST_RE.test(String(sender.url || ""))) return;
      p.cancel?.();
      pending = null;
      p.resolve(msg);
      return;
    }
  });
}

export async function collectQuickSightDashboard(tabId, pageUrl, name) {
  const dashboardId = dashboardIdFromUrl(pageUrl);
  if (!dashboardId) return null;

  await chrome.tabs.update(tabId, { url: pageUrl });
  await waitAt(tabId, pageUrl);

  const endAt = Date.now() + 150000;
  const runId = `r${++runSeq}-${Date.now().toString(36)}`;
  const collectMsg = {
    type: "QS_COLLECT",
    runId,
    dashboardId,
    name: name || "",
    timing: {
      quietMs: 4000,
      minMs: 3000,
      maxMs: 45000,
      budgetMs: 120000,
      maxRows: MAX_ROWS,
      maxColumns: MAX_COLUMNS,
    },
  };

  const ackDeadline = Date.now() + 30000;
  let ack = { ok: false };
  while (Date.now() < ackDeadline) {
    ack = await messageAllFrames(tabId, collectMsg);
    if (ack?.ok === true) break;
    await sleep(1000);
  }
  if (!ack?.ok) return null;

  const ticker = setInterval(() => {
    void messageAllFrames(tabId, { type: "QS_TICK", runId });
  }, 1000);

  let res;
  try {
    res = await waitResult(runId, tabId, endAt);
  } finally {
    clearInterval(ticker);
  }
  if (!res || res.ok !== true) return null;

  const dash = sanitizeDashboard(res.dashboard, {
    dashboardId,
    name,
    maxRows: MAX_ROWS,
    maxColumns: MAX_COLUMNS,
  });
  if (!dash?.visuals?.length) return null;
  return dash;
}