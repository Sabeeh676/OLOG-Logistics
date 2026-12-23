/** Minimal perf-daily helpers for Amazon feed safety trimming. */

const DSP_CODE_RE = /^[A-Z0-9]{1,12}$/;
const COMPANY_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function safeParseJson(json) {
  if (typeof json === "string") {
    try {
      return JSON.parse(json);
    } catch {
      return null;
    }
  }
  return json;
}

function str(v) {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

export function parseRows(json, dataSetId) {
  const out = [];
  try {
    const key = str(dataSetId);
    if (!key) return out;

    const body = safeParseJson(json);
    if (!body || typeof body !== "object") return out;

    const table = body.tableData;
    if (!table || typeof table !== "object") return out;
    if (!Object.prototype.hasOwnProperty.call(table, key)) return out;

    const entry = table[key];
    if (!entry || typeof entry !== "object") return out;

    const rows = entry.rows;
    if (!Array.isArray(rows) || !rows.length) return out;

    for (const raw of rows) {
      let row = null;
      if (typeof raw === "string") {
        try {
          row = JSON.parse(raw);
        } catch {
          continue;
        }
      } else {
        row = raw;
      }
      if (!row || typeof row !== "object" || Array.isArray(row)) continue;
      out.push(row);
    }
  } catch {
    return out;
  }
  return out;
}

export function normalizeDspCode(v) {
  const s = str(v).toUpperCase();
  return DSP_CODE_RE.test(s) ? s : "";
}

export function normalizeCompanyId(v) {
  const s = str(v).toLowerCase();
  return COMPANY_ID_RE.test(s) ? s : "";
}