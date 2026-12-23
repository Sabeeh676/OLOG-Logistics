import * as lib from "./recon-invoices-lib.js";

const HOST = "https://logistics.amazon.com";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function bytesToB64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function result(status, text, invoiceNumber = "") {
  return { status, text: text || "", name: "", mime: "", bytesB64: "", invoiceNumber };
}

function gateHttp(url, res) {
  const finalUrl = res.finalUrl || "";
  if (/\/ap\/(signin|login)|\/signin\b/i.test(finalUrl)) return { reason: "signed-out" };
  try {
    if (res.redirected && finalUrl && new URL(finalUrl).origin + new URL(finalUrl).pathname !== new URL(url).origin + new URL(url).pathname) {
      return { reason: "signed-out" };
    }
  } catch {
    /* ignore */
  }
  if (res.status === 401) return { reason: "signed-out" };
  if (res.status === 403) return { reason: "no-access" };
  if (!(res.status >= 200 && res.status < 300)) return { reason: "http", detail: `HTTP ${res.status}` };
  return null;
}

async function getRaw(url, accept, timeoutMs = 30000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      method: "GET",
      credentials: "include",
      redirect: "follow",
      headers: { accept },
      signal: ctrl.signal,
    });
    const contentType = r.headers.get("content-type") || "";
    const redirectedUrl = r.url || "";
    const gate = gateHttp(url, { status: r.status, redirected: r.redirected, finalUrl: redirectedUrl });
    if (gate) return { ok: false, reason: gate.reason, detail: gate.detail || "" };
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length > lib.MAX_FILE_BYTES) return { ok: false, reason: "too-large" };
    return { ok: true, bytes, contentType };
  } catch (err) {
    return {
      ok: false,
      reason: "network",
      detail: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function listRows(period) {
  const url = lib.buildListUrl(HOST, lib.listWindow(period, Date.now()));
  const res = await getRaw(url, "application/json, text/plain, */*");
  if (!res.ok) return res;
  let json;
  try {
    json = JSON.parse(new TextDecoder().decode(res.bytes));
  } catch {
    return { ok: false, reason: "bad-answer" };
  }
  if (!json || typeof json !== "object" || !Array.isArray(json.rows)) {
    return { ok: false, reason: "bad-answer" };
  }
  const err = json.error;
  const hasError =
    err === true ||
    (typeof err === "string" && err.trim() !== "") ||
    (err && typeof err === "object" && Object.keys(err).length > 0);
  if (hasError) return { ok: false, reason: "list-error", detail: "Amazon reported an error" };
  return { ok: true, rows: json.rows };
}

async function takeSlot(slot, match, period, code, kind = "pdf") {
  if (!match || match.status === "none") return result("not_available", lib.notAvailableText(slot, period));
  if (match.status === "many") {
    return result("failed", lib.failText(slot, "many", period, `${match.count} listed`));
  }
  const row = match.row;
  const num = typeof row.amzlUniqueId === "string" ? row.amzlUniqueId : "";
  await sleep(400 + Math.floor(Math.random() * 600));
  const isPdf = kind === "pdf";
  const fileRes = await getRaw(
    isPdf ? lib.buildPdfUrl(HOST, row.draftInvoiceNumber) : lib.buildCsvUrl(HOST, row.draftInvoiceNumber),
    isPdf ? "application/pdf, */*" : "text/csv, */*"
  );
  if (!fileRes.ok) return result("failed", lib.failText(slot, fileRes.reason, period, fileRes.detail), num);
  const check = isPdf
    ? lib.checkPdf(fileRes.bytes, fileRes.contentType)
    : lib.checkCsv(new TextDecoder().decode(fileRes.bytes), fileRes.bytes.length, fileRes.contentType);
  if (!check.ok) return result("failed", lib.failText(slot, check.reason, period), num);
  return {
    status: "ok",
    text: "",
    name: lib.fileName(slot, code, period, row, isPdf ? "pdf" : "csv"),
    mime: isPdf ? "application/pdf" : "text/csv",
    bytesB64: bytesToB64(fileRes.bytes),
    invoiceNumber: num,
  };
}

function priorCalendarMonth(boardDate) {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(boardDate || ""));
  if (!m) return "";
  let year = Number(m[1]);
  let month = Number(m[2]) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, "0")}`;
}

export async function fetchMonthInvoices({ month, stationCode }) {
  const period = lib.monthPeriod(String(month || ""));
  const code = lib.normCode(stationCode);
  if (!period || !code) {
    return { ok: false, reason: "bad-request", text: "No month or station was given." };
  }
  const list = await listRows(period);
  if (!list.ok) return { ok: false, reason: list.reason, text: lib.listFailText(list.reason, list.detail) };
  const m = lib.matchMonth(list.rows, code, month);
  return {
    ok: true,
    month,
    prepayment: await takeSlot("prepayment", m.prepayment, period, code, "csv"),
    reconciliation: await takeSlot("reconciliation", m.reconciliation, period, code, "csv"),
  };
}

export { priorCalendarMonth };

export async function fetchWeekInvoices({ sunday, stationCode }) {
  const both = (text) => ({ revenue: result("failed", text), fantastic: result("failed", text) });
  try {
    const period = lib.weekPeriod(String(sunday || ""));
    const code = lib.normCode(stationCode);
    if (!period || !code) return both("Couldn't look for the week's invoices: no week or station was given.");
    const list = await listRows(period);
    if (!list.ok) return both(lib.listFailText(list.reason, list.detail));
    const m = lib.matchWeek(list.rows, code, sunday);
    return {
      revenue: await takeSlot("revenue", m.revenue, period, code),
      fantastic: await takeSlot("fantastic", m.fantastic, period, code),
    };
  } catch (err) {
    return both(`Couldn't read Amazon's invoices (${err instanceof Error ? err.message : String(err)}).`);
  }
}