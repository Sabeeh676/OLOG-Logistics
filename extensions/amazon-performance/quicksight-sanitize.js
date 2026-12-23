/** ES subset of quicksight-collect.js for the service worker. */

const MAX_ROWS = 5000;
const MAX_COLUMNS = 2000;
const MAX_VISUALS = 300;
const MAX_FIELDS = 100;
const MAX_STR = 300;
const SERVER_CAP = 500;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPE_RE = /^[A-Z][A-Z0-9_]{1,40}$/;
const SKIP_TYPES = ["NARRATION"];

function str(v, max) {
  return typeof v === "string" ? v.slice(0, max || MAX_STR) : "";
}

function num(v) {
  return typeof v === "number" && isFinite(v) ? v : null;
}

function own(o, k) {
  return !!o && Object.prototype.hasOwnProperty.call(o, k);
}

function latestByVisual(snapshot, dashboardId) {
  const want = String(dashboardId || "").toLowerCase();
  const best = Object.create(null);
  for (const e of snapshot?.entries || []) {
    if (!e || typeof e !== "object") continue;
    if (str(e.dashboardId, 64).toLowerCase() !== want) continue;
    const id = str(e.visualId, 200);
    if (!id) continue;
    const prev = best[id];
    if (!prev || (e.seq || 0) >= (prev.e.seq || 0)) best[id] = { e, seq: e.seq || 0 };
  }
  return Object.keys(best).map((k) => best[k].e);
}

function capRows(rows, available, rowsSeen, maxRows) {
  const limit = Number(maxRows) > 0 ? Math.min(Number(maxRows), MAX_ROWS) : MAX_ROWS;
  const list = Array.isArray(rows) ? rows : [];
  let truncated = false;
  if (available != null && available > limit) truncated = true;
  if (rowsSeen != null && rowsSeen > list.length) truncated = true;
  return { rows: list.slice(0, limit), truncated };
}

function cleanFields(fields) {
  return (Array.isArray(fields) ? fields : [])
    .map((f) => str(f, MAX_STR))
    .filter(Boolean)
    .slice(0, MAX_FIELDS);
}

function cleanMetrics(metrics) {
  return (Array.isArray(metrics) ? metrics : []).slice(0, MAX_FIELDS).map((m) => ({
    name: str(m?.name, MAX_STR),
    func: str(m?.func, 40),
  }));
}

function buildDashboard(o) {
  const dashboardId = str(o.dashboardId, 64).toLowerCase();
  const sheets = (Array.isArray(o.sheets) ? o.sheets : []).slice(0, 50).map((s, i) => ({
    index: i,
    title: str(s?.title, 200),
  }));
  if (!sheets.length) sheets.push({ index: 0, title: "" });
  const dom = o.dom && typeof o.dom === "object" ? o.dom : {};
  const latest = latestByVisual(o.snapshot, dashboardId);
  const sheetOfId = Object.create(null);
  latest.forEach((e) => {
    const d = own(dom, e.visualId) ? dom[e.visualId] : null;
    const sid = str(e.sheetId, 200);
    if (d && sid && !own(sheetOfId, sid)) sheetOfId[sid] = d.sheetIndex;
  });
  const visuals = [];
  latest.forEach((e) => {
    if (visuals.length >= MAX_VISUALS) return;
    const d = own(dom, e.visualId) && dom[e.visualId] && typeof dom[e.visualId] === "object" ? dom[e.visualId] : {};
    const type = TYPE_RE.test(str(d.type, 40)) ? d.type : TYPE_RE.test(str(e.visualType, 40)) ? e.visualType : "";
    if (SKIP_TYPES.includes(type)) return;
    let idx = num(d.sheetIndex);
    if (idx == null) idx = num(sheetOfId[str(e.sheetId, 200)]);
    if (idx == null || idx < 0 || idx >= sheets.length) idx = 0;
    const available = num(e.available);
    const capped = e.noData === true ? { rows: [], truncated: false } : capRows(e.rows, available, e.rowsSeen, o.maxRows);
    visuals.push({
      visualId: str(e.visualId, 200),
      type,
      title: str(d.title, MAX_STR).trim(),
      sheetIndex: idx,
      sheetTitle: sheets[idx].title,
      fields: cleanFields(e.fields),
      metrics: cleanMetrics(e.metrics),
      rows: capped.rows,
      available,
      noData: e.noData === true,
      truncated: capped.truncated,
    });
  });
  const cols = {};
  let n = 0;
  const colCap = Number(o.maxColumns) > 0 ? Math.min(Number(o.maxColumns), MAX_COLUMNS) : MAX_COLUMNS;
  const src = o.columns && typeof o.columns === "object" ? o.columns : {};
  Object.keys(src).forEach((k) => {
    if (n >= colCap || k.length > 200 || k === "__proto__" || typeof src[k] !== "string") return;
    cols[k] = src[k].slice(0, 200);
    n += 1;
  });
  return { dashboardId, name: str(o.name, 200), columns: cols, sheets, visuals };
}

export function sanitizeDashboard(dash, want) {
  if (!dash || typeof dash !== "object") return null;
  const w = want || {};
  const id = str(dash.dashboardId, 64).toLowerCase();
  if (!UUID_RE.test(id) || (w.dashboardId && id !== String(w.dashboardId).toLowerCase())) return null;
  const visuals = (Array.isArray(dash.visuals) ? dash.visuals : [])
    .map((v, i) => {
      if (!v || typeof v !== "object") return null;
      return {
        visualId: str(v.visualId, 200),
        dashboardId: id,
        seq: i,
        answered: true,
        visualType: v.type,
        sheetId: "",
        fields: v.fields,
        metrics: v.metrics,
        rows: v.rows,
        available: v.available,
        noData: v.noData === true,
        rowsSeen: 0,
      };
    })
    .filter(Boolean);
  const dom = Object.create(null);
  (Array.isArray(dash.visuals) ? dash.visuals : []).forEach((v) => {
    if (v && typeof v === "object" && typeof v.visualId === "string") {
      dom[v.visualId] = { type: v.type, title: v.title, sheetIndex: v.sheetIndex };
    }
  });
  const out = buildDashboard({
    dashboardId: id,
    name: str(dash.name, 200) || str(w.name, 200),
    columns: dash.columns,
    sheets: dash.sheets,
    dom,
    snapshot: { entries: visuals },
    maxRows: w.maxRows,
    maxColumns: w.maxColumns,
  });
  out.visuals.forEach((v, i) => {
    const src = (dash.visuals || []).find((x) => x && x.visualId === v.visualId);
    if (src?.truncated === true) out.visuals[i].truncated = true;
  });
  return out;
}

export const MAX_ROWS_EXPORT = MAX_ROWS;
export const MAX_COLUMNS_EXPORT = MAX_COLUMNS;

export function dashboardIdFromUrl(url) {
  try {
    const id = new URL(url).searchParams.get("dashboardId") || "";
    return UUID_RE.test(id) ? id.toLowerCase() : "";
  } catch {
    return "";
  }
}