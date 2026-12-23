/** Pure helpers for Flex invoice list + PDF fetch (DriveIQ-aligned). */

export const LIST_PATH = "/flexpayments/simpson/flexpro/invoices/getAllInvoices";
export const PDF_PATH = "/flexpayments/simpson/flexpro/invoices/invoiceDocument/";
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
const DAY_MS = 86400000;

export const CSV_PATH = "/flexpayments/invoices/getCSVDocument";

const WEEK_SLOTS = {
  revenue: { invoiceType: "SERVICE_PROVIDED", word: "revenue invoice" },
  fantastic: { invoiceType: "INCENTIVE_PAYMENT", word: "FANTASTIC invoice" },
};

const MONTH_SLOTS = {
  prepayment: { fleetInvoiceType: "PREPAYMENT", word: "Fleet prepayment" },
  reconciliation: { fleetInvoiceType: "RECONCILIATION", word: "Fleet reconciliation" },
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function pad2(n) {
  return String(n).padStart(2, "0");
}

export function parseMonth(value) {
  const m = /^(\d{4})-(\d{2})$/.exec(typeof value === "string" ? value : "");
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12 || year < 2000 || year > 2100) return null;
  return { year, month };
}

export function monthPeriod(value) {
  const m = parseMonth(value);
  if (!m) return null;
  return {
    startMs: Date.UTC(m.year, m.month - 1, 1),
    endMs: Date.UTC(m.year, m.month, 1),
    key: `${m.year}${pad2(m.month)}01`,
    label: `${MONTHS[m.month - 1]} ${m.year}`,
  };
}

export function buildCsvUrl(host, draft) {
  return (
    String(host || "https://logistics.amazon.com") +
    CSV_PATH +
    `?draftInvoiceNumber=${encodeURIComponent(String(draft || ""))}`
  );
}

export function parseDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const p = value.split("-").map(Number);
  const date = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  if (date.getUTCMonth() !== p[1] - 1 || date.getUTCDate() !== p[2]) return null;
  return date;
}

export function weekPeriod(sunday) {
  const date = parseDay(sunday);
  if (!date || date.getUTCDay() !== 0) return null;
  const day = date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return {
    startMs: date.getTime(),
    endMs: date.getTime() + 7 * DAY_MS,
    key: sunday.replace(/-/g, ""),
    day,
    label: `the week of ${day}`,
  };
}

export function listWindow(period, nowMs) {
  const start = period.startMs - 7 * DAY_MS;
  let end = Math.min(Number(nowMs) + 2 * DAY_MS, period.endMs + 62 * DAY_MS);
  if (!(end > start)) end = start + DAY_MS;
  return { startTime: start, endTime: end };
}

export function buildListUrl(host, win) {
  return (
    String(host || "https://logistics.amazon.com") +
    LIST_PATH +
    `?startTime=${encodeURIComponent(String(win.startTime))}` +
    `&endTime=${encodeURIComponent(String(win.endTime))}` +
    "&serviceProgram=flexpro"
  );
}

export function buildPdfUrl(host, draft) {
  return (
    String(host || "https://logistics.amazon.com") +
    PDF_PATH +
    encodeURIComponent(String(draft || "")) +
    "?userRoleName=EXTERNAL_USER"
  );
}

export function normCode(code) {
  return String(code == null ? "" : code)
    .trim()
    .toUpperCase();
}

function props(row) {
  return row?.batchPropertiesMap && typeof row.batchPropertiesMap === "object"
    ? row.batchPropertiesMap
    : {};
}

function eligible(row, code) {
  return (
    !!row &&
    typeof row === "object" &&
    normCode(row.serviceArea) === code &&
    code !== "" &&
    row.invoiceDraftingFlow === "ORIGINAL" &&
    typeof row.draftInvoiceNumber === "string" &&
    row.draftInvoiceNumber.trim() !== ""
  );
}

function pick(rows, test) {
  const seen = {};
  const found = [];
  for (const row of rows || []) {
    if (!test(row)) continue;
    const id = row.draftInvoiceNumber.trim();
    if (seen[id]) continue;
    seen[id] = true;
    found.push(row);
  }
  if (!found.length) return { status: "none" };
  if (found.length > 1) return { status: "many", count: found.length };
  return { status: "match", row: found[0] };
}

export function matchMonth(rows, stationCode, month) {
  const code = normCode(stationCode);
  const period = monthPeriod(month);
  const out = {};
  for (const slot of Object.keys(MONTH_SLOTS)) {
    out[slot] = pick(rows, (row) => {
      return (
        !!period &&
        eligible(row, code) &&
        row.invoiceType === "VEHICLE_PAYMENT_V2" &&
        row.fleetInvoiceType === MONTH_SLOTS[slot].fleetInvoiceType &&
        String(props(row).SERVICE_PERIOD_START_DATE || "") === period.key
      );
    });
  }
  return out;
}

export function checkCsv(text, byteLength, contentType) {
  if (byteLength > MAX_FILE_BYTES) return { ok: false, reason: "too-large" };
  const body = String(text || "").replace(/^\uFEFF/, "");
  if (!body.trim()) return { ok: false, reason: "empty" };
  if (/text\/html/i.test(String(contentType || "")) || /^\s*</.test(body)) {
    return { ok: false, reason: "signed-out" };
  }
  const first = body.split(/\r?\n/)[0] || "";
  if (!first.includes("Invoice Number")) return { ok: false, reason: "not-a-csv" };
  return { ok: true };
}

export function matchWeek(rows, stationCode, sunday) {
  const code = normCode(stationCode);
  const period = weekPeriod(sunday);
  const out = {};
  for (const slot of Object.keys(WEEK_SLOTS)) {
    out[slot] = pick(rows, (row) => {
      return (
        !!period &&
        eligible(row, code) &&
        row.invoiceType === WEEK_SLOTS[slot].invoiceType &&
        String(props(row).SERVICE_PERIOD_START_DATE || "") === period.key
      );
    });
  }
  return out;
}

export function checkPdf(bytes, contentType) {
  const len = bytes?.length || 0;
  if (!len) return { ok: false, reason: "empty" };
  if (len > MAX_FILE_BYTES) return { ok: false, reason: "too-large" };
  const head = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (head === "%PDF") return { ok: true };
  if (/text\/html/i.test(String(contentType || ""))) return { ok: false, reason: "signed-out" };
  return { ok: false, reason: "not-a-pdf" };
}

function slotWord(slot) {
  return WEEK_SLOTS[slot]?.word || MONTH_SLOTS[slot]?.word || slot;
}

export function notAvailableText(slot, period) {
  if (slot === "revenue") return `Amazon hasn't posted the revenue invoice for ${period.label} yet.`;
  if (slot === "fantastic") {
    return `Amazon lists no FANTASTIC invoice for ${period.label}. It may not be posted yet, and none is issued when the week's scorecard is below Fantastic.`;
  }
  if (slot === "prepayment") return `Amazon hasn't posted the Fleet prepayment for ${period.label} yet.`;
  if (slot === "reconciliation") {
    return `Amazon hasn't posted the Fleet reconciliation for ${period.label} yet. It usually appears around the 10th of the next month.`;
  }
  return `Amazon hasn't posted ${slotWord(slot)} for ${period.label} yet.`;
}

export function failText(slot, reason, period, detail) {
  const word = slotWord(slot);
  if (reason === "signed-out") {
    return "Amazon asked you to sign in before showing its invoices. Sign in to Amazon Logistics, then try again.";
  }
  if (reason === "no-access") {
    return "Amazon refused to show its invoices. This login may not have Payments access.";
  }
  if (reason === "many") {
    return `Amazon lists more than one ${word} for ${period.label}${detail ? ` (${detail})` : ""}, so none was taken.`;
  }
  if (reason === "not-a-pdf") return `Amazon's ${word} for ${period.label} didn't come back as a PDF.`;
  if (reason === "not-a-csv") return `Amazon's ${word} for ${period.label} didn't come back as the expected CSV.`;
  return `Couldn't download the ${word} for ${period.label} (${detail || reason || "unknown error"}).`;
}

export function listFailText(reason, detail) {
  if (reason === "signed-out") {
    return "Amazon asked you to sign in before showing its invoices. Sign in to Amazon Logistics, then try again.";
  }
  if (reason === "no-access") return "Amazon refused to show its invoice list.";
  if (reason === "bad-answer") return "Amazon's invoice list didn't come back as expected.";
  return `Couldn't read Amazon's invoice list (${detail || reason || "unknown error"}).`;
}

export function safePart(value) {
  return String(value || "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function fileName(slot, stationCode, period, row, ext) {
  const id = safePart(row?.amzlUniqueId || row?.draftInvoiceNumber || "");
  return [safePart(normCode(stationCode)), slot, period.key, id].filter(Boolean).join("-") + `.${ext}`;
}