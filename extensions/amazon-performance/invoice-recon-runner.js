import {
  amazonWeekOf,
  buildHarmonyUrl,
  buildSupplementaryPerfUrl,
  priorWeekSunday,
  RECON_PATHS,
  shortDay,
} from "./recon-lib.js";
import { fetchWeekInvoices } from "./recon-invoices-fetch.js";
import { parseAmazonContext, CONTEXT_URL } from "./amazon-session.js";
import { postInvoiceRecon } from "./sync.js";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function b64ToBytes(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

const WST_TEXT = {
  "not-approved": (ctx) =>
    `Amazon is still taking changes to the week of ${ctx.day} (${ctx.detail}).${
      ctx.until ? ` Try again from ${ctx.until}.` : ""
    }`,
  "no-data": (ctx) => `Amazon has no Work Summary data for the week of ${ctx.day} yet.`,
  "page-not-loaded": (ctx) =>
    `Amazon's Work Summary Tool didn't load the week of ${ctx.day}. Check you're signed in.`,
  "wrong-station": (ctx) =>
    `Amazon station mismatch for ${ctx.code} (listed as ${ctx.detail}). Check OLOG company settings.`,
  "station-not-listed": (ctx) => `Amazon doesn't list ${ctx.code} on this account.`,
  "not-a-zip": () => "Amazon didn't send a zip file. You may be signed out.",
};

const CAPACITY_TEXT = {
  "not-posted": (ctx) =>
    `Capacity Reliability for Week ${ctx.week} (week of ${ctx.day}) isn't posted yet.`,
  "list-timeout": () => "Supplementary Reports didn't load. Check you're signed in.",
  "wrong-station": (ctx) => `Capacity file ${ctx.detail} isn't for ${ctx.code}.`,
  "not-an-xlsx": () => "Capacity Reliability link didn't return a spreadsheet.",
  "no-company": () => "OLOG is missing the Amazon company id (Settings → Company → Amazon).",
  "signed-out": () => "Amazon asked you to sign in.",
};

function toResult(kind, res, ctx) {
  if (res?.ok === true && res.bytesB64) {
    return { status: "ok", name: res.name || "", mime: res.mime || "", bytesB64: res.bytesB64 };
  }
  const reason = res?.reason || "capture-failed";
  const texts = kind === "wst" ? WST_TEXT : CAPACITY_TEXT;
  const text = texts[reason]
    ? texts[reason]({ ...ctx, detail: res?.detail || "", until: res?.until || "" })
    : "";
  return {
    status: res?.notAvailable ? "not_available" : "failed",
    text:
      text ||
      `${kind}: ${reason}${res?.detail ? ` (${res.detail})` : ""}`,
  };
}

function invoiceResult(r) {
  if (!r || typeof r !== "object") {
    return { status: "failed", text: "Couldn't read Amazon invoices.", name: "", mime: "", bytesB64: "" };
  }
  return {
    status: r.status || "failed",
    text: String(r.text || ""),
    name: String(r.name || ""),
    mime: String(r.mime || ""),
    bytesB64: typeof r.bytesB64 === "string" ? r.bytesB64 : "",
    invoiceNumber: String(r.invoiceNumber || ""),
  };
}

async function fetchServiceAreaId(stationCode) {
  const url =
    "https://logistics.amazon.com/fleet-management/api/add-vehicle-form-schema-data?attributes=serviceStations";
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) return null;
  const json = await res.json();
  const list = json?.data?.serviceStations;
  const want = String(stationCode || "")
    .trim()
    .toUpperCase();
  if (!Array.isArray(list)) return null;
  for (const row of list) {
    if (String(row?.stationCode || "").trim().toUpperCase() === want && row.serviceAreaId) {
      return String(row.serviceAreaId);
    }
  }
  return null;
}

async function readAmazonProviderId() {
  const res = await fetch(CONTEXT_URL, { credentials: "include" });
  if (!res.ok) return "";
  const session = parseAmazonContext(await res.json());
  return session?.providerId || "";
}

async function messageReconTab(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content-recon.js", "content.js"],
    });
    return chrome.tabs.sendMessage(tabId, message);
  }
}

async function waitTabLoaded(tabId, pathWant, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (tab?.status === "complete" && tab.url) {
      try {
        if (new URL(tab.url).pathname === pathWant || /signin|login/i.test(tab.url)) return tab;
      } catch {
        /* ignore */
      }
    }
    await sleep(300);
  }
  throw new Error("Amazon page didn't finish loading.");
}

function isLoginUrl(url) {
  return /signin|login/i.test(String(url || ""));
}

export async function publishInvoiceRecon(stored, state, pluginConfig, importCtx) {
  const stationCode = String(importCtx.stationCode || pluginConfig?.defaultStationCode || "")
    .trim()
    .toUpperCase();
  const boardDate = importCtx.importDay;
  const sunday = priorWeekSunday(boardDate);
  const week = sunday ? amazonWeekOf(sunday) : null;
  if (!week || !stationCode) {
    return "Invoice recon: need a station and a valid week.";
  }

  const ctx = { day: shortDay(sunday), code: stationCode, week: week.week };
  const said = await fetchServiceAreaId(stationCode);
  if (!said) {
    return `Invoice recon: Amazon doesn't list station ${stationCode}.`;
  }

  const providerId = await readAmazonProviderId();
  if (!providerId) {
    return "Invoice recon: sign in to logistics.amazon.com first.";
  }

  const companyId = String(pluginConfig?.amazon?.companyId || importCtx.companyId || "").trim();
  if (!companyId) {
    return "Invoice recon: add Amazon company id in OLOG Settings → Company → Amazon.";
  }

  const host = "https://logistics.amazon.com";
  const harmonyUrl = buildHarmonyUrl(host, {
    path: RECON_PATHS.HARMONY_PATH,
    serviceAreaId: said,
    sunday,
  });

  if (!state.tabId) {
    const created = await chrome.tabs.create({ url: harmonyUrl, active: false });
    state.tabId = created.id;
    await chrome.storage.local.set({ syncTabId: created.id });
  } else {
    await chrome.tabs.update(state.tabId, { url: harmonyUrl });
  }
  await waitTabLoaded(state.tabId, RECON_PATHS.HARMONY_PATH);

  let tab = await chrome.tabs.get(state.tabId);
  if (isLoginUrl(tab.url)) {
    return "Invoice recon: Amazon needs a sign-in.";
  }

  const wstRaw = await messageReconTab(state.tabId, {
    type: "OLOG_RECON_CAPTURE_WST",
    sunday,
    serviceAreaId: said,
    stationCode,
    providerId,
  });
  const wst = toResult("wst", wstRaw, ctx);

  const perfUrl = buildSupplementaryPerfUrl(stationCode, companyId, week.label);
  await chrome.tabs.update(state.tabId, { url: perfUrl });
  await waitTabLoaded(state.tabId, "/performance");

  tab = await chrome.tabs.get(state.tabId);
  let capacity = toResult(
    "capacity",
    isLoginUrl(tab.url) ? { reason: "signed-out" } : await messageReconTab(state.tabId, {
        type: "OLOG_RECON_FIND_CAPACITY",
        weekNum: week.week,
        stationCode,
      }),
    ctx
  );

  const invoices = await fetchWeekInvoices({ sunday, stationCode });

  const payload = {
    sunday,
    stationCode,
    weekLabel: week.label,
    files: {
      wst,
      capacity,
      revenue: invoiceResult(invoices.revenue),
      fantastic: invoiceResult(invoices.fantastic),
    },
  };

  try {
    const summary = await postInvoiceRecon(stored, payload);
    const okCount = Object.values(payload.files).filter((f) => f.status === "ok").length;
    return summary || `Invoice recon: saved ${okCount} of 4 files for ${stationCode} (${week.label}).`;
  } catch (error) {
    return error instanceof Error ? error.message : "Invoice recon upload failed.";
  }
}

export function priorReconSunday(boardDate) {
  return priorWeekSunday(boardDate);
}